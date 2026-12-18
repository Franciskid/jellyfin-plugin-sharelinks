using Jellyfin.Database.Implementations.Entities;
using Jellyfin.Plugin.ShareLinks.Configuration;
using Jellyfin.Plugin.ShareLinks.Services;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Entities;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace Jellyfin.Plugin.ShareLinks.Tests;

public sealed class GuestWatchProgressServiceTests
{
    private readonly Mock<IUserDataManager> _userData = new();
    private readonly Mock<IUserManager> _users = new();
    private readonly List<UserItemData> _saved = new();
    private readonly User _guest = TestSupport.Guest();
    private readonly User _regular = TestSupport.Regular();
    private readonly Episode _episode = TestSupport.Item<Episode>();
    private readonly GuestWatchProgressService _service;

    public GuestWatchProgressServiceTests()
    {
        TestSupport.EnsurePlugin();
        _users.Setup(u => u.GetUserById(_guest.Id)).Returns(_guest);
        _users.Setup(u => u.GetUserById(_regular.Id)).Returns(_regular);

        // Like Jellyfin: every save raises UserDataSaved before SaveUserData returns.
        _userData
            .Setup(m => m.SaveUserData(It.IsAny<User>(), It.IsAny<BaseItem>(), It.IsAny<UserItemData>(), It.IsAny<UserDataSaveReason>(), It.IsAny<CancellationToken>()))
            .Callback((User user, BaseItem item, UserItemData data, UserDataSaveReason reason, CancellationToken _) =>
            {
                _saved.Add(data);
                if (_saved.Count > 10)
                {
                    throw new InvalidOperationException("Clearing saved again and again.");
                }

                _userData.Raise(m => m.UserDataSaved += null, Saved(user, item, data, reason));
            });
        _service = new GuestWatchProgressService(_userData.Object, _users.Object, NullLogger<GuestWatchProgressService>.Instance);
    }

    [Fact]
    public void ProgressIsNotSavedByDefault()
    {
        Assert.False(new PluginConfiguration().SaveGuestPlaybackProgress);
    }

    [Fact]
    public async Task AGuestsPlaybackIsClearedOnceThroughJellyfinsEvent()
    {
        await _service.StartAsync(CancellationToken.None);

        // What Jellyfin's session manager does when a player reports progress.
        _userData.Object.SaveUserData(_guest, _episode, Watched(), UserDataSaveReason.PlaybackProgress, CancellationToken.None);

        Assert.Equal(2, _saved.Count);
        var cleared = _saved[1];
        Assert.Equal(0, cleared.PlaybackPositionTicks);
        Assert.False(cleared.Played);
        Assert.Equal(0, cleared.PlayCount);
        Assert.Null(cleared.LastPlayedDate);
        Assert.True(cleared.IsFavorite);

        await _service.StopAsync(CancellationToken.None);
        _saved.Clear();
        _userData.Object.SaveUserData(_guest, _episode, Watched(), UserDataSaveReason.PlaybackProgress, CancellationToken.None);
        Assert.Single(_saved);
    }

    [Fact]
    public void ProgressIsKeptWhenTheSettingIsOn()
    {
        _service.Handle(Saved(_guest, _episode, Watched(), UserDataSaveReason.PlaybackFinished), new PluginConfiguration { SaveGuestPlaybackProgress = true });
        Assert.Empty(_saved);
    }

    [Fact]
    public void RealUsersAreNeverTouched()
    {
        _service.Handle(Saved(_regular, _episode, Watched(), UserDataSaveReason.PlaybackProgress), new PluginConfiguration());
        Assert.Empty(_saved);
    }

    [Fact]
    public void NothingHappensWhileThePluginIsOff()
    {
        _service.Handle(Saved(_guest, _episode, Watched(), UserDataSaveReason.PlaybackProgress), new PluginConfiguration { Enabled = false });
        Assert.Empty(_saved);
    }

    [Fact]
    public void AFailedClearDoesNotFailThePlaybackReport()
    {
        _userData
            .Setup(m => m.SaveUserData(It.IsAny<User>(), It.IsAny<BaseItem>(), It.IsAny<UserItemData>(), It.IsAny<UserDataSaveReason>(), It.IsAny<CancellationToken>()))
            .Throws(new InvalidOperationException("database is locked"));

        _service.Handle(Saved(_guest, _episode, Watched(), UserDataSaveReason.PlaybackProgress), new PluginConfiguration());
    }

    private static UserItemData Watched() => new()
    {
        Key = "k",
        PlaybackPositionTicks = 30 * TimeSpan.TicksPerSecond,
        Played = true,
        PlayCount = 1,
        LastPlayedDate = DateTime.UtcNow,
        IsFavorite = true
    };

    private static UserDataSaveEventArgs Saved(User user, BaseItem item, UserItemData data, UserDataSaveReason reason) => new()
    {
        UserId = user.Id,
        Item = item,
        UserData = data,
        SaveReason = reason,
        Keys = new List<string> { data.Key }
    };

    [Theory]
    [InlineData(UserDataSaveReason.PlaybackStart)]
    [InlineData(UserDataSaveReason.PlaybackProgress)]
    [InlineData(UserDataSaveReason.PlaybackFinished)]
    public void PlaybackThatLeftProgressIsCleared(UserDataSaveReason reason)
    {
        Assert.True(GuestWatchProgressService.ShouldClear(reason, new UserItemData { Key = "k", PlaybackPositionTicks = 42 }));
        Assert.True(GuestWatchProgressService.ShouldClear(reason, new UserItemData { Key = "k", Played = true }));
        Assert.True(GuestWatchProgressService.ShouldClear(reason, new UserItemData { Key = "k", PlayCount = 1, LastPlayedDate = DateTime.UtcNow }));
    }

    [Fact]
    public void ClearedDataIsLeftAlone()
    {
        // The save that clears comes back through the same event.
        var cleared = GuestWatchProgressService.Cleared(new UserItemData { Key = "k", PlaybackPositionTicks = 42, Played = true, PlayCount = 3, LastPlayedDate = DateTime.UtcNow });
        Assert.False(GuestWatchProgressService.ShouldClear(UserDataSaveReason.PlaybackProgress, cleared));
        Assert.False(GuestWatchProgressService.ShouldClear(UserDataSaveReason.PlaybackProgress, null));
    }

    [Theory]
    [InlineData(UserDataSaveReason.TogglePlayed)]
    [InlineData(UserDataSaveReason.UpdateUserRating)]
    [InlineData(UserDataSaveReason.UpdateUserData)]
    public void WhatTheGuestSetThemselvesIsKept(UserDataSaveReason reason)
    {
        Assert.False(GuestWatchProgressService.ShouldClear(reason, new UserItemData { Key = "k", Played = true, PlaybackPositionTicks = 42 }));
    }

    [Fact]
    public void ClearingKeepsFavouritesRatingsAndTracks()
    {
        var cleared = GuestWatchProgressService.Cleared(new UserItemData
        {
            Key = "k",
            PlaybackPositionTicks = 42,
            Played = true,
            PlayCount = 2,
            LastPlayedDate = DateTime.UtcNow,
            IsFavorite = true,
            Rating = 8,
            AudioStreamIndex = 2,
            SubtitleStreamIndex = 3
        });

        Assert.Equal("k", cleared.Key);
        Assert.Equal(0, cleared.PlaybackPositionTicks);
        Assert.False(cleared.Played);
        Assert.Equal(0, cleared.PlayCount);
        Assert.Null(cleared.LastPlayedDate);
        Assert.True(cleared.IsFavorite);
        Assert.Equal(8, cleared.Rating);
        Assert.Equal(2, cleared.AudioStreamIndex);
        Assert.Equal(3, cleared.SubtitleStreamIndex);
    }
}

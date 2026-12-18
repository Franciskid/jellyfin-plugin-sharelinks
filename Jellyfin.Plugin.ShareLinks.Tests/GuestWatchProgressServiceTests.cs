using Jellyfin.Plugin.ShareLinks.Services;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Model.Entities;
using Xunit;

namespace Jellyfin.Plugin.ShareLinks.Tests;

public sealed class GuestWatchProgressServiceTests
{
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

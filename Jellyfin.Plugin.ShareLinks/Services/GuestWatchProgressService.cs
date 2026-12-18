using System;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Database.Implementations.Entities;
using Jellyfin.Plugin.ShareLinks.Configuration;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Entities;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.ShareLinks.Services;

/// <summary>
/// Keeps guests from leaving a resume point or a watched mark behind, unless the
/// admin turned <see cref="PluginConfiguration.SaveGuestPlaybackProgress"/> on.
/// </summary>
/// <remarks>
/// Every viewer of a multi-use link is the same Jellyfin user, so whatever one of them
/// watched would otherwise decide where the next one starts. Jellyfin has no per-user
/// switch for this, so the playback state is put back right after Jellyfin saves it.
/// Favourites, ratings and the chosen audio and subtitle tracks are left as they are.
/// </remarks>
public sealed class GuestWatchProgressService : IHostedService
{
    private readonly IUserDataManager _userDataManager;
    private readonly IUserManager _userManager;
    private readonly ILogger<GuestWatchProgressService> _logger;

    /// <summary>Initializes a new instance of the <see cref="GuestWatchProgressService"/> class.</summary>
    public GuestWatchProgressService(IUserDataManager userDataManager, IUserManager userManager, ILogger<GuestWatchProgressService> logger)
    {
        _userDataManager = userDataManager;
        _userManager = userManager;
        _logger = logger;
    }

    /// <inheritdoc />
    public Task StartAsync(CancellationToken cancellationToken)
    {
        _userDataManager.UserDataSaved += OnUserDataSaved;
        return Task.CompletedTask;
    }

    /// <inheritdoc />
    public Task StopAsync(CancellationToken cancellationToken)
    {
        _userDataManager.UserDataSaved -= OnUserDataSaved;
        return Task.CompletedTask;
    }

    /// <summary>Gets a value indicating whether a save is playback leaving progress behind.</summary>
    public static bool ShouldClear(UserDataSaveReason reason, UserItemData? data)
    {
        if (data is null)
        {
            return false;
        }

        var playback = reason is UserDataSaveReason.PlaybackStart or UserDataSaveReason.PlaybackProgress or UserDataSaveReason.PlaybackFinished;

        // Clearing saves again, and that save comes back here with nothing left to clear.
        return playback && (data.PlaybackPositionTicks != 0 || data.Played || data.PlayCount != 0 || data.LastPlayedDate.HasValue);
    }

    /// <summary>The same data without its playback state.</summary>
    public static UserItemData Cleared(UserItemData data)
    {
        ArgumentNullException.ThrowIfNull(data);
        return new UserItemData
        {
            Key = data.Key,
            IsFavorite = data.IsFavorite,
            Rating = data.Rating,
            AudioStreamIndex = data.AudioStreamIndex,
            SubtitleStreamIndex = data.SubtitleStreamIndex
        };
    }

    /// <summary>Clears what a guest's playback just saved, when the configuration says to.</summary>
    public void Handle(UserDataSaveEventArgs e, PluginConfiguration? config)
    {
        ArgumentNullException.ThrowIfNull(e);
        if (config is null || !config.Enabled || config.SaveGuestPlaybackProgress || e.Item is null || !ShouldClear(e.SaveReason, e.UserData))
        {
            return;
        }

        try
        {
            var user = _userManager.GetUserById(e.UserId);
            if (!IsGuest(user))
            {
                return;
            }

            _userDataManager.SaveUserData(user!, e.Item, Cleared(e.UserData), e.SaveReason, CancellationToken.None);
        }
        catch (Exception ex)
        {
            // A failure here must not fail the playback report that triggered it.
            _logger.LogWarning(ex, "ShareLinks: could not clear a guest's progress on {Item}.", e.Item.Name);
        }
    }

    private void OnUserDataSaved(object? sender, UserDataSaveEventArgs e)
    {
        Handle(e, Plugin.Instance?.Configuration);
    }

    private static bool IsGuest(User? user)
    {
        return user is not null
            && string.Equals(user.AuthenticationProviderId, GuestAuthenticationProvider.ProviderId, StringComparison.Ordinal);
    }
}

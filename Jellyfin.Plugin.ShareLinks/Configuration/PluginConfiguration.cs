using System;
using MediaBrowser.Model.Plugins;

namespace Jellyfin.Plugin.ShareLinks.Configuration;

/// <summary>
/// Plugin configuration persisted by Jellyfin.
/// </summary>
public class PluginConfiguration : BasePluginConfiguration
{
    /// <summary>Gets or sets a value indicating whether the plugin is enabled.</summary>
    public bool Enabled { get; set; } = true;

    /// <summary>Gets or sets the default share expiry in hours.</summary>
    public int DefaultExpiryHours { get; set; } = 24;

    /// <summary>Gets or sets the maximum allowed share expiry in hours.</summary>
    public int MaxExpiryHours { get; set; } = 720;

    /// <summary>
    /// Gets or sets an override for the public base URL used when building
    /// absolute share links. Empty means "derive from the incoming request".
    /// </summary>
    public string PublicBaseUrlOverride { get; set; } = string.Empty;

    /// <summary>
    /// Gets or sets the prefix used when creating guest user names.
    /// </summary>
    public string GuestUsernamePrefix { get; set; } = "share-";

    /// <summary>Gets or sets a value indicating whether shares may transcode.</summary>
    public bool AllowTranscoding { get; set; } = true;

    /// <summary>Gets or sets a value indicating whether shares may remux.</summary>
    public bool AllowRemuxing { get; set; } = true;

    /// <summary>
    /// Gets or sets the bitrate limit for guests outside the local network, in Mbit/s.
    /// 0 leaves Jellyfin's own Internet streaming limit in charge.
    /// </summary>
    public int GuestRemoteBitrateLimitMbps { get; set; } = 0;

    /// <summary>
    /// Gets or sets a value indicating whether guests leave a resume point and watched
    /// marks behind. Off by default: every viewer of a multi-use link is the same user,
    /// so one viewer's progress would decide where the next one starts.
    /// </summary>
    public bool SaveGuestPlaybackProgress { get; set; }

    /// <summary>Gets or sets the cleanup interval, in minutes.</summary>
    public int CleanupIntervalMinutes { get; set; } = 60;

    /// <summary>Gets or sets a value indicating whether links default to one use.</summary>
    public bool OneUseDefault { get; set; } = true;

    /// <summary>
    /// Gets or sets how many people may watch a multi-use link at the same time.
    /// 0 means no limit. One-use links are always a single viewer regardless.
    /// </summary>
    public int MaxConcurrentViewers { get; set; } = 10;

    /// <summary>Gets or sets a value indicating whether guest-mode lockdown is enabled.</summary>
    public bool GuestModeLockdownEnabled { get; set; } = true;

    /// <summary>
    /// Gets or sets a comma-separated list of CSS selectors that are hidden from guest
    /// sessions in the web client. Used to suppress other plugins' injected UI (search
    /// bars, floating buttons) so a guest only sees the shared title. Empty by default.
    ///
    /// This is cosmetic only. It runs in the browser, so it tidies the guest's view but
    /// enforces nothing: the access boundary is the share tag policy plus
    /// <see cref="GuestPluginApiGuardEnabled"/>.
    /// </summary>
    public string GuestHiddenSelectors { get; set; } = string.Empty;

    /// <summary>
    /// Gets or sets a value indicating whether share guests are refused access to other
    /// plugins' API endpoints. Jellyfin's own API stays reachable, since the share tag
    /// policy already bounds it and playback depends on it. On by default: a guest holds
    /// a real access token, so without this any installed plugin answers them directly.
    /// </summary>
    public bool GuestPluginApiGuardEnabled { get; set; } = true;

    /// <summary>
    /// Gets or sets the plugin ids that guests may reach despite the guard. Empty by
    /// default, so a newly installed plugin is refused without anyone having to
    /// remember it. Opt a plugin in when it genuinely needs to serve guests: an
    /// intro-skip plugin, for instance, is called by the client mid-playback.
    /// </summary>
    public string[] GuestAllowedPluginIds { get; set; } = Array.Empty<string>();

    /// <summary>
    /// Gets or sets a value indicating whether administrators can create watch-party
    /// links, which put every guest into a SyncPlay group opened for the link.
    /// </summary>
    public bool WatchPartyEnabled { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether every regular user may create share
    /// links. Off by default. A regular user can only share what they can open
    /// themselves, and guest accounts can never share.
    /// </summary>
    public bool AllowAllUsersToShare { get; set; }

    /// <summary>
    /// Gets or sets the ids of the regular users who may create share links when
    /// <see cref="AllowAllUsersToShare"/> is off. Administrators always can.
    /// </summary>
    public string[] SharingUserIds { get; set; } = Array.Empty<string>();

    /// <summary>
    /// Gets or sets how many links a regular user may have live at once. 0 means no
    /// limit. Administrators are not limited.
    /// </summary>
    public int MaxLinksPerUser { get; set; } = 20;
}

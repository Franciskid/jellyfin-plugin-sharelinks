(function () {
    var pluginId = '68540b76-ee74-436d-85ff-2abc884bbea6';
    var copyLabel = 'Copy Stream URL';
    var actionLabel = 'ShareLink';
    var clientVersion = '1.3.1.0';
    var allowedItemStorageKey = 'sharelinks.allowedItemId';
    var guestClassName = 'sharelinks-guest';
    var hiddenAttr = 'data-sharelinks-hidden';
    var injectedAttr = 'data-sharelinks-injected';
    var configPromise = null;
    var configPromiseUserId = null;
    var shareOptionsPromise = null;
    var shareOptionsPromiseUserId = null;
    var toastHost = null;
    var toastHostObserver = null;
    var userPromise = null;
    var userPromiseUserId = null;
    var guestStatePromise = null;
    var guestStatePromiseUserId = null;
    var booted = false;
    var scanQueued = false;
    var bootRetry = null;
    var observer = null;
    var menuContext = null;
    // Mirrors ShareableItemPolicy on the server, which has the final say.
    var shareableItemTypes = [
        'movie', 'series', 'season', 'episode', 'video', 'musicvideo', 'trailer',
        'audio', 'musicalbum', 'musicartist', 'audiobook',
        'photo', 'photoalbum', 'book', 'boxset', 'playlist', 'folder', 'tvchannel'
    ];
    // Types SyncPlay can play together. Photos, books and live channels are out.
    var watchPartyItemTypes = [
        'movie', 'series', 'season', 'episode', 'video', 'musicvideo', 'trailer',
        'audio', 'musicalbum', 'musicartist', 'audiobook', 'boxset', 'playlist', 'folder'
    ];
    var partyJoin = { state: 'idle', attempts: 0, notSharedShown: false };
    var menuTriggerSelector = '[data-action="menu"], .btnMoreCommands, .btnCardOptions, .cardOverlayButton';
    var itemTypeCache = {};
    var itemTypeInFlight = {};
    var shareTagPattern = /^sharelinks-[0-9a-f]{32}$/i;
    var tagHiddenAttr = 'data-sharelinks-tag-hidden';
    var historyPatched = false;
    var itemMenuActionIds = [
        'resume', 'playallfromhere', 'queue', 'queuenext', 'shuffle', 'instantmix',
        'multiselect', 'addtocollection', 'addtoplaylist', 'editplaylist',
        'removefromcollection', 'removefromplaylist', 'movetotop', 'movetobottom',
        'download', 'downloadall', 'copy-stream', 'delete', 'edit', 'editimages',
        'editsubtitles', 'editlyrics', 'identify', 'moremediainfo', 'refresh',
        'record', 'canceltimer', 'cancelseriestimer', 'share', 'album', 'artist',
        'lyrics',
        // Older Jellyfin web builds used these ids for the same commands.
        'moreinfo', 'mediainfo', 'editmetadata', 'playlist', 'copystream'
    ];
    var durationOptions = [
        { label: '1 hour', hours: 1 },
        { label: '2 hours', hours: 2 },
        { label: '4 hours', hours: 4 },
        { label: '6 hours', hours: 6 },
        { label: '12 hours', hours: 12 },
        { label: '1 day', hours: 24 },
        { label: '2 days', hours: 48 },
        { label: '7 days', hours: 168 }
    ];

    function isFrench() {
        var lang = (document.documentElement.getAttribute('lang')
            || (navigator && (navigator.language || navigator.userLanguage))
            || 'en');
        return /^fr/i.test(lang);
    }

    var STRINGS = {
        en: {
            modalTitle: 'Create guest link',
            modalBody: 'Choose how long this link should stay valid.',
            dateLabel: 'Or pick an exact expiry date and time:',
            create: 'Create',
            cancel: 'Cancel',
            copy: 'Copy',
            done: 'Done',
            pickDateFirst: 'Pick a date and time first.',
            dateInvalid: 'That date is not valid.',
            pickFuture: 'Pick a time in the future.',
            multiUseLabel: 'Let several people use this link',
            multiUseHint: 'The link keeps working for anyone you send it to until it expires, instead of dying once the first person opens it.',
            multiUseLimit: 'Up to {count} of them can watch at the same time.',
            resultMultiUseNote: 'Anyone you send this link to can open it until it expires.',
            cannotDetermineItem: 'Could not determine which item to share. Open the item page and retry.',
            adminOnly: 'Your account is not allowed to create share links.',
            disabled: 'ShareLinks is disabled.',
            noShareUrl: 'The server did not return a share URL.',
            couldNotCreate: 'Could not create a guest link.',
            copiedNote: 'The link was copied to your clipboard.',
            notCopiedNote: 'The link was created, but the browser blocked automatic clipboard access.',
            resultCopiedTitle: 'Share link copied',
            resultCreatedTitle: 'Share link created',
            toastCopied: 'Share link copied.',
            toastManual: 'Select and copy the link manually.',
            watchPartyLabel: 'Watch together',
            watchPartyHint: 'Opens a SyncPlay group for you now. Everyone who opens the link joins it and follows your playback. The link stops working when the group closes.',
            watchPartyHintSingle: 'Opens a SyncPlay group for you now. The person who opens the link joins it and follows your playback. Tick "Let several people use this link" to invite more than one. The link stops working when the group closes.',
            hostOnlyLabel: 'Only I can pause, seek or change what plays',
            hostOnlyHint: 'Guests still follow along, and the group still waits for anyone who is buffering.',
            resultPartyNote: 'You are now in the watch party\'s SyncPlay group. Press play when you are ready and your guests will follow.',
            resultPartyTitle: 'Watch party link copied',
            partyJoined: 'You joined the watch party.',
            partyHostOnly: 'The host controls playback.',
            partyNotShared: 'The host is playing something that wasn\'t shared with you. You will join as soon as they switch.',
            partyEnded: 'This watch party has ended.',
            unavailableTitle: 'This shared title can\'t be opened',
            unavailableBody: 'The link may have ended, or the title changed on the server. Try again, or sign out to use Jellyfin normally.',
            tryAgain: 'Try again',
            signOut: 'Sign out',
            hour: 'hour', hours: 'hours', day: 'day', days: 'days'
        },
        fr: {
            modalTitle: 'Créer un lien invité',
            modalBody: 'Choisissez la durée de validité de ce lien.',
            dateLabel: 'Ou choisissez une date et une heure d\'expiration précises :',
            create: 'Créer',
            cancel: 'Annuler',
            copy: 'Copier',
            done: 'Terminé',
            pickDateFirst: 'Choisissez d\'abord une date et une heure.',
            dateInvalid: 'Cette date n\'est pas valide.',
            pickFuture: 'Choisissez une date dans le futur.',
            multiUseLabel: 'Autoriser plusieurs personnes à utiliser ce lien',
            multiUseHint: 'Le lien reste valable pour toutes les personnes à qui vous l\'envoyez jusqu\'à son expiration, au lieu de mourir dès la première ouverture.',
            multiUseLimit: 'Jusqu\'a {count} d\'entre elles peuvent regarder en meme temps.',
            resultMultiUseNote: 'Toutes les personnes à qui vous envoyez ce lien peuvent l\'ouvrir jusqu\'à son expiration.',
            cannotDetermineItem: 'Impossible de déterminer l\'élément à partager. Ouvrez la page du média et réessayez.',
            adminOnly: 'Votre compte n\'est pas autorisé à créer des liens de partage.',
            disabled: 'ShareLinks est désactivé.',
            noShareUrl: 'Le serveur n\'a pas renvoyé de lien de partage.',
            couldNotCreate: 'Impossible de créer le lien invité.',
            copiedNote: 'Le lien a été copié dans le presse-papiers.',
            notCopiedNote: 'Le lien a été créé, mais le navigateur a bloqué l\'accès automatique au presse-papiers.',
            resultCopiedTitle: 'Lien de partage copié',
            resultCreatedTitle: 'Lien de partage créé',
            toastCopied: 'Lien de partage copié.',
            toastManual: 'Sélectionnez et copiez le lien manuellement.',
            watchPartyLabel: 'Regarder ensemble',
            watchPartyHint: 'Ouvre tout de suite un groupe SyncPlay pour vous. Toutes les personnes qui ouvrent le lien le rejoignent et suivent votre lecture. Le lien cesse de fonctionner quand le groupe se ferme.',
            watchPartyHintSingle: 'Ouvre tout de suite un groupe SyncPlay pour vous. La personne qui ouvre le lien le rejoint et suit votre lecture. Cochez « Autoriser plusieurs personnes à utiliser ce lien » pour en inviter plusieurs. Le lien cesse de fonctionner quand le groupe se ferme.',
            hostOnlyLabel: 'Je suis seul à pouvoir mettre en pause, avancer ou changer ce qui est lu',
            hostOnlyHint: 'Les invités suivent quand même, et le groupe attend toujours ceux qui chargent.',
            resultPartyNote: 'Vous êtes dans le groupe SyncPlay du visionnage. Lancez la lecture quand vous êtes prêt et vos invités suivront.',
            resultPartyTitle: 'Lien de visionnage copié',
            partyJoined: 'Vous avez rejoint le visionnage.',
            partyHostOnly: 'L\'hôte contrôle la lecture.',
            partyNotShared: 'L\'hôte lit quelque chose qui ne vous a pas été partagé. Vous rejoindrez dès qu\'il changera.',
            partyEnded: 'Ce visionnage est terminé.',
            unavailableTitle: 'Ce titre partagé ne peut pas être ouvert',
            unavailableBody: 'Le lien a peut-être expiré, ou le titre a changé sur le serveur. Réessayez, ou déconnectez-vous pour utiliser Jellyfin normalement.',
            tryAgain: 'Réessayer',
            signOut: 'Se déconnecter',
            hour: 'heure', hours: 'heures', day: 'jour', days: 'jours'
        }
    };

    function t(key) {
        var lang = isFrench() ? 'fr' : 'en';
        return (STRINGS[lang] && STRINGS[lang][key]) || STRINGS.en[key] || key;
    }

    function durationLabel(hours) {
        if (hours < 24) {
            return hours + ' ' + t(hours === 1 ? 'hour' : 'hours');
        }
        var d = hours / 24;
        return d + ' ' + t(d === 1 ? 'day' : 'days');
    }

    window.ShareLinksClientVersion = clientVersion;

    function ready() {
        return !!window.ApiClient && !!window.document && !!document.body;
    }

    function start() {
        if (booted) {
            return;
        }

        if (!ready()) {
            if (!bootRetry) {
                bootRetry = window.setTimeout(function () {
                    bootRetry = null;
                    start();
                }, 250);
            }
            return;
        }

        booted = true;
        installHooks();
        scheduleWork();
    }

    function installHooks() {
        if (!historyPatched) {
            historyPatched = true;
            patchHistory();
        }

        window.addEventListener('hashchange', scheduleWork, true);
        window.addEventListener('popstate', scheduleWork, true);

        document.addEventListener('pointerdown', function (event) {
            rememberMenuContext(event.target);
        }, true);

        observer = new MutationObserver(scheduleWork);
        observer.observe(document.body, { childList: true, subtree: true });

        window.setInterval(scheduleWork, 3000);
    }

    function patchHistory() {
        var pushState = history.pushState;
        var replaceState = history.replaceState;

        history.pushState = function () {
            var result = pushState.apply(this, arguments);
            scheduleWork();
            return result;
        };

        history.replaceState = function () {
            var result = replaceState.apply(this, arguments);
            scheduleWork();
            return result;
        };
    }

    function scheduleWork() {
        if (scanQueued || !ready()) {
            return;
        }

        scanQueued = true;
        window.requestAnimationFrame(function () {
            scanQueued = false;
            refresh().catch(function () {
                // Best effort only. The menu hook should never block the web UI.
            });
        });
    }

    async function refresh() {
        rememberAllowedItemFromRoute();
        await applyGuestLockdown();
        await hideShareTagsFromNonAdmins();
        await scanForMoreMenuActions();
    }

    function apiGet(path) {
        return ApiClient.ajax({
            type: 'GET',
            url: ApiClient.getUrl(path),
            dataType: 'json'
        });
    }

    function apiPost(path, body) {
        return ApiClient.ajax({
            type: 'POST',
            url: ApiClient.getUrl(path),
            dataType: 'json',
            contentType: 'application/json',
            data: JSON.stringify(body || {})
        });
    }

    /**
     * Cached per signed-in user, like getCurrentUser(). The script loads on the
     * login page, where this request is refused; cached for the page's lifetime,
     * that empty answer outlived the sign-in, and the create popup ignored the
     * admin's settings until a reload. Pass fresh to skip the cache, so settings
     * saved since the page loaded apply too.
     */
    function getConfig(fresh) {
        var userId = currentApiUserId();
        if (fresh || !configPromise || configPromiseUserId !== userId) {
            configPromiseUserId = userId;
            configPromise = ApiClient.getPluginConfiguration(pluginId).catch(function () {
                return {};
            });
        }
        return configPromise;
    }

    /**
     * Whether the signed-in user may share, and the defaults for the create popup.
     * Asked of the plugin rather than read from its configuration, which only an
     * administrator can fetch. The server decides again on every create; this only
     * keeps the menu entry away from people it would refuse.
     */
    function getShareOptions(fresh) {
        var userId = currentApiUserId();
        if (fresh || !shareOptionsPromise || shareOptionsPromiseUserId !== userId) {
            shareOptionsPromiseUserId = userId;
            shareOptionsPromise = apiGet('ShareLinks/CreateOptions').catch(function () {
                return null;
            });
        }
        return shareOptionsPromise;
    }

    function canShare(options) {
        return !!(options && options.CanShare === true);
    }

    /**
     * The web client is a single page app: signing out or switching accounts does
     * not reload the document, so anything cached for "the current user" has to be
     * keyed to the session it came from. Caching it for the lifetime of the page
     * let an admin's verdict survive into the next user's session.
     */
    function getCurrentUser() {
        var userId = currentApiUserId();
        if (!userPromise || userPromiseUserId !== userId) {
            userPromiseUserId = userId;
            userPromise = apiGet('Users/Me').catch(function () {
                return null;
            });
        }

        return userPromise;
    }

    function currentApiUserId() {
        try {
            return (window.ApiClient && ApiClient.getCurrentUserId && ApiClient.getCurrentUserId()) || '';
        } catch (error) {
            return '';
        }
    }

    function getGuestState() {
        var userId = currentApiUserId();
        if (!guestStatePromise || guestStatePromiseUserId !== userId) {
            guestStatePromiseUserId = userId;
            guestStatePromise = apiGet('ShareLinks/GuestState').catch(function () {
                return null;
            });
        }

        return guestStatePromise;
    }

    function hideBlockedGuestMenuItems() {
        var nodes = document.querySelectorAll('.actionSheetMenuItem');
        Array.prototype.forEach.call(nodes, function (node) {
            if (!node || node.getAttribute('data-sharelinks-blocked') === '1') {
                return;
            }

            var dataId = String(node.getAttribute('data-id') || '').toLowerCase();
            var label = getVisibleLabel(node).toLowerCase();
            var icon = node.querySelector('.material-icons');
            var iconClass = icon ? String(icon.className || '') : '';

            var blocked = dataId === 'playlist'
                || dataId === 'addtoplaylist'
                || dataId === 'addtocollection'
                || label.indexOf('liste de lecture') >= 0
                || label.indexOf('playlist') >= 0
                || label.indexOf('add to collection') >= 0
                || label.indexOf('ajouter à la collection') >= 0
                || (iconClass.indexOf('playlist_add') >= 0 && dataId !== 'queue' && dataId !== 'queuenext');

            if (blocked) {
                node.setAttribute('data-sharelinks-blocked', '1');
                node.style.setProperty('display', 'none', 'important');
            }
        });
    }

    async function applyGuestLockdown() {
        var context = await getGuestContext();
        if (!context.locked) {
            return;
        }

        ensureGuestStyle();
        ensurePluginHideStyle(context.hiddenSelectors);
        hideGuestControls();
        hideBlockedGuestMenuItems();
        maybeJoinWatchParty(context);

        // UX-only lockdown: the guest user's real access boundary is still the
        // server-side policy and item tags. This just keeps the web client out
        // of the user's way, while still letting the guest browse into the
        // shared tree (series -> season -> episode) when the server says the
        // item is visible to them.
        if (!context.allowedItemId) {
            return;
        }

        // Sending the guest to a title they cannot fetch leaves jellyfin-web's
        // details page on its spinner for good, with every way out hidden. Find out
        // first, and say so instead when it cannot be opened.
        var reachable = allowedItemReachable(context.allowedItemId);
        if (reachable === false) {
            showSharedItemUnavailable(context.allowedItemId);
            return;
        }

        var verdict = await checkAllowedLocation(context.allowedItemId);
        if (verdict === false && reachable === true) {
            navigateToItem(context.allowedItemId);
        }
        // verdict === true: allowed, do nothing.
        // verdict === null, or reachable still unknown: a check is in flight and
        // reruns this when it settles; do nothing to avoid flicker.
    }

    /**
     * Whether the guest can fetch the shared item: true, false, or null while that is
     * being asked. Shares the visibility cache with checkAllowedLocation().
     */
    function allowedItemReachable(allowedItemId) {
        var id = String(allowedItemId).toLowerCase();
        if (Object.prototype.hasOwnProperty.call(itemVisibilityCache, id)) {
            return itemVisibilityCache[id];
        }

        if (!itemVisibilityInFlight[id]) {
            itemVisibilityInFlight[id] = fetchItemVisibility(id);
        }

        return null;
    }

    var loggedOnce = {};

    /**
     * Writes one line to the browser console, once per key, so the guest flow can be
     * followed from a user's console log without flooding it on every DOM tick.
     */
    function logOnce(key, level, message, detail) {
        if (loggedOnce[key]) {
            return;
        }

        loggedOnce[key] = true;
        try {
            var write = (window.console && (console[level] || console.log)) || function () {};
            write.call(console, '[ShareLinks] ' + message, detail === undefined ? '' : detail);
        } catch (error) {
            // Logging must never break the page.
        }
    }

    function showSharedItemUnavailable(itemId) {
        logOnce('unavailable:' + itemId, 'warn', 'The shared item cannot be opened by this guest; showing the way out instead of redirecting.', { itemId: itemId });
        if (document.getElementById('ShareLinksUnavailable')) {
            return;
        }

        var overlay = document.createElement('div');
        overlay.id = 'ShareLinksUnavailable';
        overlay.setAttribute('role', 'alertdialog');
        overlay.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:100000;display:flex;align-items:center;justify-content:center;'
            + 'background:rgba(16,16,16,0.96);color:#fff;font-family:inherit;padding:16px;box-sizing:border-box;';

        var panel = document.createElement('div');
        panel.style.cssText = 'max-width:32rem;text-align:center;';

        var title = document.createElement('h2');
        title.textContent = t('unavailableTitle');
        var body = document.createElement('p');
        body.style.cssText = 'opacity:0.8;line-height:1.5;';
        body.textContent = t('unavailableBody');

        var actions = document.createElement('div');
        actions.style.cssText = 'display:flex;flex-wrap:wrap;gap:12px;justify-content:center;margin-top:24px;';
        actions.appendChild(overlayButton(t('tryAgain'), true, function () {
            window.location.reload();
        }));
        actions.appendChild(overlayButton(t('signOut'), false, signOutGuest));

        panel.appendChild(title);
        panel.appendChild(body);
        panel.appendChild(actions);
        overlay.appendChild(panel);
        document.body.appendChild(overlay);
    }

    function overlayButton(label, primary, onClick) {
        var button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.style.cssText = 'font:inherit;padding:10px 18px;border-radius:6px;cursor:pointer;'
            + (primary ? 'background:#00a4dc;border:1px solid #00a4dc;color:#fff;' : 'background:transparent;border:1px solid #888;color:#fff;');
        button.addEventListener('click', onClick);
        return button;
    }

    /**
     * Ends the guest's session and forgets its login in this browser, then opens the
     * normal sign-in page. Only offered when the shared title cannot be opened, so
     * nothing the guest could still watch is given up.
     */
    function signOutGuest() {
        var serverId = '';
        try {
            serverId = (ApiClient.serverId && ApiClient.serverId()) || '';
        } catch (error) {
            serverId = '';
        }

        var forget = function () {
            try {
                var credentials = JSON.parse(localStorage.getItem('jellyfin_credentials') || 'null');
                if (credentials && Array.isArray(credentials.Servers)) {
                    credentials.Servers.forEach(function (server) {
                        if (server && (!serverId || server.Id === serverId)) {
                            delete server.AccessToken;
                            delete server.UserId;
                        }
                    });
                    localStorage.setItem('jellyfin_credentials', JSON.stringify(credentials));
                }
            } catch (error) {
                // Storage blocked: the token is already dead on the server.
            }

            window.location.replace(window.location.pathname.replace(/[^/]*$/, ''));
        };

        Promise.resolve()
            .then(function () {
                return ApiClient.logout();
            })
            .catch(function () {
                // Signing out of an ended session can fail; forget it either way.
            })
            .then(forget);
    }

    async function getGuestContext() {
        var config = await getConfig();
        var user = await getCurrentUser();
        var state = await getGuestState();
        var prefix = config && config.GuestUsernamePrefix ? String(config.GuestUsernamePrefix) : 'share-';
        var username = user && user.Name ? String(user.Name) : '';
        var lockdownEnabled = config && config.GuestModeLockdownEnabled !== false;
        if (state && state.lockdownEnabled === false) {
            lockdownEnabled = false;
        }

        var locked = lockdownEnabled && (
            (username && username.indexOf(prefix) === 0)
            || !!(state && (state.IsGuest === true || state.isGuest === true || state.GuestUserId || state.guestUserId))
        );
        if (locked) {
            logOnce('guest:' + currentApiUserId(), state ? 'info' : 'warn', state ? 'Guest view.' : 'Guest view, but the server did not answer GuestState.', {
                user: username,
                shareId: state && (state.ShareId || state.shareId),
                allowedItemId: extractAllowedItemId(state),
                expiresAtUtc: state && (state.ExpiresAtUtc || state.expiresAtUtc),
                route: location.hash
            });
        }
        return {
            locked: locked,
            allowedItemId: extractAllowedItemId(state) || sessionStorage.getItem(allowedItemStorageKey) || null,
            username: username,
            prefix: prefix,
            lockdownEnabled: lockdownEnabled,
            hiddenSelectors: (state && (state.HiddenSelectors || state.hiddenSelectors)) || '',
            watchParty: !!(state && (state.WatchParty || state.watchParty)),
            hostOnly: !!(state && (state.WatchPartyHostOnly || state.watchPartyHostOnly))
        };
    }

    /**
     * Puts this browser's session into the watch party's SyncPlay group, once per
     * page load: a reload loses the web client's SyncPlay state, and joining again
     * is how it gets it back. The server picks the group from the guest's share, so
     * nothing here says which group to join. It has to wait for the WebSocket,
     * since that is how the server tells the client it joined. The server is the
     * one to ask: it answers 425 until this session's socket is up. On Jellyfin 12
     * window.ApiClient isn't the client that holds the socket, so it always says
     * closed and a guest asking it never joined.
     */
    function maybeJoinWatchParty(context) {
        if (!context.watchParty || partyJoin.state !== 'idle') {
            return;
        }

        partyJoin.state = 'pending';
        partyJoin.hostOnly = context.hostOnly;
        attemptPartyJoin();
    }

    function attemptPartyJoin() {
        partyJoin.attempts += 1;
        if (partyJoin.attempts > 120) {
            partyJoin.state = 'done';
            return;
        }

        apiPost('ShareLinks/WatchParty/Join').then(function () {
            partyJoin.state = 'joined';
            notify(t('partyJoined') + (partyJoin.hostOnly ? ' ' + t('partyHostOnly') : ''));
        }).catch(function (error) {
            var status = error && error.status;
            if (status === 425) {
                window.setTimeout(attemptPartyJoin, 1500);
            } else if (status === 409) {
                if (!partyJoin.notSharedShown) {
                    partyJoin.notSharedShown = true;
                    notify(t('partyNotShared'));
                }
                window.setTimeout(attemptPartyJoin, 10000);
            } else if (status === 410) {
                partyJoin.state = 'done';
                notify(t('partyEnded'));
            } else {
                partyJoin.state = 'done';
            }
        });
    }

    function extractAllowedItemId(state) {
        if (!state) {
            return null;
        }

        return state.AllowedItemId || state.allowedItemId || state.ItemId || state.itemId || state.ShareItemId || state.shareItemId || null;
    }

    function ensureGuestStyle() {
        if (document.body.classList.contains(guestClassName)) {
            return;
        }

        document.body.classList.add(guestClassName);
        if (document.getElementById('ShareLinksGuestStyle')) {
            return;
        }

        var style = document.createElement('style');
        style.id = 'ShareLinksGuestStyle';
        style.textContent = 'body.' + guestClassName + ' [' + hiddenAttr + '="1"],'
            + ' body.' + guestClassName + ' .headerHomeButton,'
            + ' body.' + guestClassName + ' .mainDrawerButton,'
            + ' body.' + guestClassName + ' .headerSearchButton,'
            + ' body.' + guestClassName + ' [data-action="addtoplaylist"],'
            + ' body.' + guestClassName + ' [data-action="addtocollection"],'
            + ' body.' + guestClassName + ' [data-id="playlist"],'
            // The Modern layout (the default from Jellyfin 12) renders its own header
            // instead of .skinHeader, so its controls need their own selectors here.
            + ' body.' + guestClassName + ' .MuiAppBar-root a[href^="#/"],'
            + ' body.' + guestClassName + ' .MuiAppBar-root [aria-controls="app-user-menu"],'
            + ' body.' + guestClassName + ' .MuiAppBar-root .MuiToolbar-root > button:first-child,'
            + ' body.' + guestClassName + ' [data-id="addtocollection"] { display: none !important; }'
            // Cards stay clickable so guests can navigate season/episode cards on a shared series;
            // checkAllowedLocation() verifies the destination server-side and redirects if disallowed.
            + ' body.' + guestClassName + ' #castCollapsible a,'
            + ' body.' + guestClassName + ' .detailsGroupItem a,'
            + ' body.' + guestClassName + ' .genresGroup a,'
            + ' body.' + guestClassName + ' .studiosGroup a,'
            + ' body.' + guestClassName + ' .itemTags a,'
            + ' body.' + guestClassName + ' .mediaInfoItem a { pointer-events: none !important; cursor: default !important; }';
        document.head.appendChild(style);
    }

    function ensurePluginHideStyle(selectors) {
        var value = String(selectors || '').split(',').map(function (part) {
            return part.trim();
        }).filter(Boolean);
        var existing = document.getElementById('ShareLinksPluginHideStyle');
        if (value.length === 0) {
            if (existing) {
                existing.remove();
            }
            return;
        }

        var css = value.join(', ') + ' { display: none !important; }';
        if (existing) {
            if (existing.textContent !== css) {
                existing.textContent = css;
            }
            return;
        }

        var style = document.createElement('style');
        style.id = 'ShareLinksPluginHideStyle';
        style.textContent = css;
        document.head.appendChild(style);
    }

    function hideGuestControls() {
        var roots = [
            document.querySelector('.skinHeader'),
            document.querySelector('.mainDrawer'),
            document.querySelector('.mainDrawerPanel'),
            document.querySelector('.pageContainer'),
            document.body
        ].filter(Boolean);
        var keywords = ['home', 'search', 'library', 'settings', 'download', 'share'];

        roots.forEach(function (root) {
            Array.from(root.querySelectorAll('button, a, [role="button"], [role="menuitem"]')).forEach(function (node) {
                if (shouldHideNode(node, keywords)) {
                    node.setAttribute(hiddenAttr, '1');
                }
            });
        });
    }

    function shouldHideNode(node, keywords) {
        if (!node || node.getAttribute(hiddenAttr) === '1') {
            return false;
        }

        var label = getVisibleLabel(node).toLowerCase();
        if (!label) {
            return false;
        }

        return keywords.some(function (word) {
            return label.indexOf(word) >= 0;
        });
    }

    function getVisibleLabel(node) {
        return normalizeText(node.getAttribute('aria-label') || node.getAttribute('title') || node.textContent || '');
    }

    function normalizeText(value) {
        return String(value || '').replace(/\s+/g, ' ').trim();
    }

    function isItemGuid(value) {
        return /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i.test(String(value || '').trim());
    }

    async function scanForMoreMenuActions() {
        var options = await getShareOptions();
        if (!canShare(options)) {
            // Take back anything injected for a previous session rather than only
            // skipping: a switch inside the SPA leaves the old DOM in place.
            removeInjectedActions();
            return;
        }

        var container = findOpenActionContainer();
        if (!container || container.querySelector('[' + injectedAttr + '="1"]')) {
            return;
        }

        var itemId = resolveMenuItemId();
        if (!itemId || isShareableItem(itemId) !== true) {
            // Either this is not an item menu we can share from (a person, a
            // studio, a library...) or the type lookup is still running.
            // fetchItemType() re-runs this scan once the verdict is known.
            return;
        }

        appendActionSection(container, itemId);
    }

    function removeInjectedActions() {
        Array.prototype.forEach.call(document.querySelectorAll('[' + injectedAttr + '="1"]'), function (node) {
            node.remove();
        });
    }

    /**
     * Records which item's "more" menu is about to open. The action sheet is a
     * detached, body-level element with no link back to the card or row it was
     * opened from, so the trigger that was just pressed is the only reliable
     * signal. Any other pointerdown clears the context, so a stale item can never
     * be picked up by a later menu.
     */
    function rememberMenuContext(target) {
        var node = target;
        while (node && node !== document) {
            if (isMenuTrigger(node)) {
                menuContext = {
                    itemId: findItemIdInAncestors(node),
                    isPageMenu: !!(node.classList && node.classList.contains('btnMoreCommands')),
                    ts: Date.now()
                };
                return;
            }
            node = node.parentElement;
        }

        menuContext = null;
    }

    function isMenuTrigger(node) {
        if (!node || !node.matches) {
            return false;
        }

        if (node.matches(menuTriggerSelector)) {
            return true;
        }

        return node.tagName === 'BUTTON' && !!node.querySelector('.material-icons.more_vert');
    }

    function findItemIdInAncestors(node) {
        var current = node;
        while (current && current !== document) {
            var id = readItemIdFromNode(current);
            if (id) {
                return id;
            }
            current = current.parentElement;
        }

        return null;
    }

    /** The item whose menu is open right now, or null when we cannot tell. */
    function resolveMenuItemId() {
        if (!menuContext || (Date.now() - menuContext.ts) > 15000) {
            return null;
        }

        if (menuContext.itemId) {
            return menuContext.itemId;
        }

        // The detail page's own "..." button sits in the page header, outside any
        // element carrying the item id, so the route is the item in that case.
        return menuContext.isPageMenu ? (parseItemIdFromUrl() || findItemIdInDocument()) : null;
    }

    /**
     * Returns true when the item is a movie, series, season or episode, false when
     * it is anything else (a person, a studio, a library, a track), and null while
     * the lookup is still in flight.
     */
    function isShareableItem(itemId) {
        var id = String(itemId || '').toLowerCase();
        if (!isItemGuid(id)) {
            return false;
        }

        if (Object.prototype.hasOwnProperty.call(itemTypeCache, id)) {
            return shareableItemTypes.indexOf(itemTypeCache[id]) >= 0;
        }

        if (!itemTypeInFlight[id]) {
            itemTypeInFlight[id] = fetchItemType(id);
        }

        return null;
    }

    function fetchItemType(id) {
        return Promise.resolve()
            .then(function () {
                return ApiClient.getItem(ApiClient.getCurrentUserId(), id);
            })
            .then(function (item) {
                itemTypeCache[id] = String((item && item.Type) || '').toLowerCase();
            })
            .catch(function () {
                itemTypeCache[id] = '';
            })
            .finally(function () {
                delete itemTypeInFlight[id];
                scheduleWork();
            });
    }

    /**
     * The share tag has to sit in the item's real Tags for Jellyfin's own tag policy
     * to confine the guest, which means every user would otherwise see a
     * "sharelinks-..." chip on the title and an entry in the library's tag filter.
     * Administrators keep seeing them; for everyone else they are taken back out of
     * the DOM. This is the web UI only - the tag is still in the API payload.
     */
    async function hideShareTagsFromNonAdmins() {
        // Deliberately only skipped for a confirmed administrator. If the lookup
        // failed we do not know who this is, and the safe answer is to hide.
        var user = await getCurrentUser();
        if (isAdministrator(user)) {
            return;
        }

        stripShareTagChips();
        hideShareTagFilters();
    }

    function stripShareTagChips() {
        Array.prototype.forEach.call(document.querySelectorAll('.itemTags'), function (container) {
            var removed = 0;
            Array.prototype.forEach.call(container.querySelectorAll('a'), function (chip) {
                if (!shareTagPattern.test(normalizeText(chip.textContent))) {
                    return;
                }

                removeChipSeparator(chip);
                chip.remove();
                removed += 1;
            });

            if (removed > 0 && !container.querySelector('a')) {
                // Nothing but the "Tags:" prefix would be left over.
                container.textContent = '';
                container.classList.add('hide');
            }
        });
    }

    /** Drops the ", " text node Jellyfin puts between two tag chips. */
    function removeChipSeparator(chip) {
        var separator = /^\s*,\s*$/;
        var next = chip.nextSibling;
        if (next && next.nodeType === 3 && separator.test(next.nodeValue)) {
            next.parentNode.removeChild(next);
            return;
        }

        var previous = chip.previousSibling;
        if (previous && previous.nodeType === 3 && separator.test(previous.nodeValue)) {
            previous.parentNode.removeChild(previous);
        }
    }

    function hideShareTagFilters() {
        Array.prototype.forEach.call(document.querySelectorAll('.chkTagFilter'), function (input) {
            if (input.getAttribute(tagHiddenAttr) === '1') {
                return;
            }

            if (!shareTagPattern.test(String(input.getAttribute('data-filter') || ''))) {
                return;
            }

            input.setAttribute(tagHiddenAttr, '1');
            var row = input.closest('label') || input.parentElement;
            if (row) {
                row.style.setProperty('display', 'none', 'important');
            }
        });
    }

    function isCopyStreamUrlLabel(label) {
        var value = normalizeText(label).toLowerCase();
        if (!value) {
            return false;
        }

        return value === copyLabel.toLowerCase()
            || (value.indexOf('copy') >= 0 && value.indexOf('stream') >= 0 && value.indexOf('url') >= 0)
            || (value.indexOf('copier') >= 0 && value.indexOf('url') >= 0 && (value.indexOf('flux') >= 0 || value.indexOf('stream') >= 0));
    }

    function isItemMenuAction(node) {
        if (!node || !node.getAttribute) {
            return false;
        }

        var id = String(node.getAttribute('data-id') || '').toLowerCase();
        if (id && itemMenuActionIds.indexOf(id) >= 0) {
            return true;
        }

        return isCopyStreamUrlLabel(getVisibleLabel(node));
    }

    function findOpenActionContainer() {
        var selectors = [
            '.actionSheet',
            '.actionsheet',
            '[role="menu"]'
        ];

        for (var i = 0; i < selectors.length; i += 1) {
            var nodes = document.querySelectorAll(selectors[i]);
            for (var j = 0; j < nodes.length; j += 1) {
                var node = nodes[j];
                if (isVisible(node) && looksLikeActionContainer(node)) {
                    return node;
                }
            }
        }

        return null;
    }

    function looksLikeActionContainer(node) {
        if (node.querySelector('select, input:not([type="checkbox"]):not([type="radio"]), textarea')) {
            return false;
        }

        var items = Array.from(node.querySelectorAll('.actionSheetMenuItem, .actionsheetMenuItem'))
            .filter(isVisible);
        if (items.length < 2 || items.length > 40) {
            return false;
        }

        return items.some(function (item) {
            return isItemMenuAction(item);
        });
    }

    function findBestActionTemplate(container) {
        var actions = Array.from(container.querySelectorAll('.actionSheetMenuItem, .actionsheetMenuItem'))
            .filter(isVisible)
            .filter(function (node) {
                return node.getAttribute(injectedAttr) !== '1';
            });

        return actions.length ? actions[0] : null;
    }

    function isVisible(node) {
        return !!(node && (node.offsetWidth || node.offsetHeight || node.getClientRects().length));
    }

    /**
     * Appends the ShareLink action as its own section at the very bottom of the
     * menu, separated from the native commands by the same divider Jellyfin
     * renders between its own groups.
     */
    function appendActionSection(container, itemId) {
        var template = findBestActionTemplate(container);
        if (!template) {
            return;
        }

        var scroller = container.querySelector('.actionSheetScroller') || template.parentElement;
        if (!scroller) {
            return;
        }

        var divider = document.createElement('div');
        divider.className = 'actionsheetDivider';
        divider.setAttribute(injectedAttr, '1');

        var action = buildShareAction(template, itemId, container);

        // Jellyfin puts its Cancel button in a trailing .buttons block inside the
        // scroller; our section belongs after the last command but above that.
        var cancelBlock = scroller.querySelector('.buttons');
        if (cancelBlock) {
            cancelBlock.insertAdjacentElement('beforebegin', divider);
            divider.insertAdjacentElement('afterend', action);
            return;
        }

        scroller.appendChild(divider);
        scroller.appendChild(action);
    }

    function buildShareAction(template, itemId, container) {
        var action = template.cloneNode(true);
        action.setAttribute(injectedAttr, '1');
        action.setAttribute('type', 'button');
        action.removeAttribute('id');
        action.removeAttribute('href');
        action.removeAttribute('onclick');
        action.removeAttribute('target');
        action.removeAttribute('download');
        action.removeAttribute('autoFocus');
        // The clone inherits the template's data-id (e.g. 'edit'), which would
        // duplicate an existing menu item's id and let the action sheet run that
        // command instead; strip it.
        action.removeAttribute('data-id');
        action.setAttribute('aria-label', actionLabel);
        action.setAttribute('title', actionLabel);
        action.dataset.sharelinksItemId = itemId;

        setActionLabel(action);
        setActionIcon(action);

        action.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            closeActionSheet(container);
            void createGuestLink(itemId);
        }, true);

        return action;
    }

    function setActionLabel(action) {
        Array.from(action.querySelectorAll('.listItemBodyText.secondary, .listItemAside')).forEach(function (node) {
            node.remove();
        });

        var text = action.querySelector('.actionSheetItemText') || action.querySelector('.listItemBodyText');
        if (text) {
            text.textContent = actionLabel;
            return;
        }

        action.textContent = actionLabel;
    }

    function setActionIcon(action) {
        var icon = action.querySelector('.material-icons');
        if (!icon) {
            icon = document.createElement('span');
            icon.setAttribute('aria-hidden', 'true');
            action.insertBefore(icon, action.firstChild);
        }

        icon.className = 'actionsheetMenuItemIcon listItemIcon listItemIcon-transparent material-icons share';
        icon.style.removeProperty('visibility');
    }

    /**
     * Dismisses the native action sheet so our dialog is not stacked on top of it.
     * The sheet's own close button exists only on TV layouts. On desktop, jellyfin-web
     * closes a sheet when its dialog container gets a mousedown and a click aimed at
     * the container itself (a click on the backdrop), and ignores Escape outside the
     * TV layout. Escape stays as the last fallback.
     */
    function closeActionSheet(container) {
        var closeButton = container.querySelector('.btnCloseActionSheet');
        if (closeButton) {
            closeButton.click();
            return;
        }

        var dialogContainer = container.closest && container.closest('.dialogContainer');
        if (dialogContainer) {
            dialogContainer.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
            dialogContainer.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
            return;
        }

        container.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'Escape',
            keyCode: 27,
            which: 27,
            bubbles: true,
            cancelable: true
        }));
    }

    function parseItemIdFromUrl() {
        var sources = [location.hash, location.search, location.href];
        for (var i = 0; i < sources.length; i += 1) {
            var text = sources[i];
            var match = text.match(/[?&](?:id|itemId)=([^&#]+)/i);
            if (match && match[1]) {
                var decoded = decodeURIComponent(match[1]);
                if (isItemGuid(decoded)) {
                    return decoded;
                }
            }
        }

        return null;
    }

    function findItemIdInDocument() {
        var selectors = [
            '#itemDetailPage',
            '.detailPage',
            '.itemDetailPage',
            '[data-itemid]',
            '[data-id]'
        ];

        for (var i = 0; i < selectors.length; i += 1) {
            var nodes = document.querySelectorAll(selectors[i]);
            for (var j = 0; j < nodes.length; j += 1) {
                var id = readItemIdFromNode(nodes[j]);
                if (id) {
                    return id;
                }
            }
        }

        return null;
    }

    function readItemIdFromNode(node) {
        if (!node || !node.getAttribute) {
            return null;
        }

        var candidates = [
            node.getAttribute('data-itemid'),
            node.getAttribute('data-id'),
            node.getAttribute('data-item-id')
        ];

        for (var i = 0; i < candidates.length; i += 1) {
            if (isItemGuid(candidates[i])) {
                return candidates[i];
            }
        }

        return null;
    }

    function isAdministrator(user) {
        return !!(user && user.Policy && user.Policy.IsAdministrator === true);
    }

    function rememberAllowedItemFromRoute() {
        if (!isDetailsOrPlaybackRoute()) {
            return;
        }

        var itemId = parseItemIdFromUrl() || findItemIdInDocument();
        if (itemId) {
            sessionStorage.setItem(allowedItemStorageKey, itemId);
        }
    }

    function isDetailsOrPlaybackRoute() {
        return /#\/(?:details|video|playback|list|item)/i.test(location.hash || '');
    }

    var itemVisibilityCache = {};
    var itemVisibilityInFlight = {};

    function parseCandidateIdsFromUrl() {
        var sources = [location.hash, location.search, location.href];
        var keys = ['id', 'seriesId', 'parentId', 'topParentId'];
        var found = [];

        for (var k = 0; k < keys.length; k += 1) {
            var pattern = new RegExp('[?&]' + keys[k] + '=([^&#]+)', 'i');
            for (var i = 0; i < sources.length; i += 1) {
                var text = sources[i];
                var match = text.match(pattern);
                if (match && match[1]) {
                    var decoded = decodeURIComponent(match[1]);
                    if (isItemGuid(decoded) && found.indexOf(decoded) < 0) {
                        found.push(decoded);
                    }
                    break;
                }
            }
        }

        return found;
    }

    /**
     * Returns true/false when the verdict for the current location is already
     * known, or null while it is still being resolved (or the route is not one
     * we verify). A true/false verdict for a given id is cached so the mutation
     * observer re-running this on every DOM tick does not spam the API.
     */
    function checkAllowedLocation(allowedItemId) {
        var hash = location.hash || '';
        // The players and the play queue, including music's now-playing page. What
        // they play was already checked by the server.
        if (/#\/(?:video|playback|queue|nowplaying)(?:[?/]|$)/i.test(hash)) {
            return true;
        }

        if (!/#\/(?:details|item|list)/i.test(hash)) {
            return false;
        }

        var candidates = parseCandidateIdsFromUrl();
        var normalizedAllowed = String(allowedItemId || '').toLowerCase();

        if (candidates.length === 0) {
            // Details/list route we could not extract an id from: fall back to
            // the strict same-item check rather than guessing.
            return false;
        }

        if (candidates.some(function (id) { return id.toLowerCase() === normalizedAllowed; })) {
            return true;
        }

        // None of the candidate ids is the shared item itself. Ask the server
        // whether the current user (the guest) can actually fetch any of them -
        // the AllowedTags policy is the real access boundary, so a successful
        // fetch means the guest is allowed to be here (e.g. a season/episode
        // inside a shared series or season).
        return resolveServerVisibility(candidates);
    }

    function resolveServerVisibility(candidates) {
        var pending = false;

        for (var i = 0; i < candidates.length; i += 1) {
            var id = candidates[i].toLowerCase();
            if (Object.prototype.hasOwnProperty.call(itemVisibilityCache, id)) {
                if (itemVisibilityCache[id] === true) {
                    return true;
                }
                continue;
            }

            pending = true;
            if (!itemVisibilityInFlight[id]) {
                itemVisibilityInFlight[id] = fetchItemVisibility(id);
            }
        }

        // No definitive "allowed" verdict yet. If at least one candidate is
        // still being checked, stay neutral (no redirect) until it settles.
        // Only report a definitive rejection once every candidate has a
        // cached, negative verdict.
        return pending ? null : false;
    }

    function fetchItemVisibility(id) {
        return Promise.resolve()
            .then(function () {
                var userId = ApiClient.getCurrentUserId();
                return ApiClient.getItem(userId, id);
            })
            .then(function () {
                itemVisibilityCache[id] = true;
                return true;
            })
            .catch(function (error) {
                itemVisibilityCache[id] = false;
                logOnce('hidden:' + id, 'info', 'Item is not visible to this guest.', { itemId: id, status: error && error.status });
                return false;
            })
            .finally(function () {
                delete itemVisibilityInFlight[id];
                scheduleWork();
            });
    }

    function navigateToItem(itemId) {
        var target = '#/details?id=' + encodeURIComponent(itemId);
        if (location.hash !== target) {
            logOnce('redirect:' + location.hash, 'info', 'Sent the guest back to the shared item.', { from: location.hash, itemId: itemId });
            location.hash = target;
        }
    }

    async function createGuestLink(itemId) {
        if (!isItemGuid(itemId)) {
            notify(t('cannotDetermineItem'));
            return;
        }

        try {
            var config = await getShareOptions(true);
            if (!canShare(config)) {
                notify(t('adminOnly'));
                return;
            }

            if (config && config.Enabled === false) {
                notify(t('disabled'));
                return;
            }

            var itemType = itemTypeCache[String(itemId).toLowerCase()] || '';
            var partyAllowed = config.WatchPartyEnabled !== false && watchPartyItemTypes.indexOf(itemType) >= 0;
            var result = await chooseExpiryHours(config, partyAllowed, function (expiryHours, multiUse, party) {
                var payload = {
                    itemId: itemId,
                    expiryHours: expiryHours,
                    oneUse: !multiUse,
                    watchParty: !!(party && party.enabled),
                    hostOnlyControl: !!(party && party.hostOnly)
                };

                var shareUrlPromise = apiPost('ShareLinks/Admin/Create', payload).then(function (response) {
                    var shareUrl = response && (response.ShareUrl || response.shareUrl);
                    if (!shareUrl) {
                        throw new Error(t('noShareUrl'));
                    }

                    return shareUrl;
                });

                var copiedPromise = copyTextWhenReady(shareUrlPromise);
                return shareUrlPromise.then(function (shareUrl) {
                    return copiedPromise.catch(function () {
                        return false;
                    }).then(function (copied) {
                        return {
                            shareUrl: shareUrl,
                            copied: copied,
                            multiUse: !!multiUse,
                            watchParty: payload.watchParty
                        };
                    });
                });
            });
            if (!result) {
                return;
            }

            showShareResult(result.shareUrl, result.copied, result.multiUse, result.watchParty);
        } catch (error) {
            notify(extractErrorMessage(error, t('couldNotCreate')));
        }
    }

    function pad2(value) {
        return (value < 10 ? '0' : '') + value;
    }

    function toLocalDatetimeValue(date) {
        return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate())
            + 'T' + pad2(date.getHours()) + ':' + pad2(date.getMinutes());
    }

    function chooseExpiryHours(config, partyAllowed, onChoose) {
        var maxHours = clampPositiveInteger(config && config.MaxExpiryHours, 720);
        var options = durationOptions.filter(function (option) {
            return option.hours <= maxHours;
        }).map(function (option) {
            return {
                label: durationLabel(option.hours),
                hours: option.hours
            };
        });
        var nowMs = Date.now();
        var minDate = new Date(nowMs + 5 * 60000);
        var maxDate = new Date(nowMs + maxHours * 3600000);
        var defaultDate = new Date(nowMs + 168 * 3600000);
        if (defaultDate.getTime() > maxDate.getTime()) {
            defaultDate = maxDate;
        }

        return openModal({
            title: t('modalTitle'),
            body: t('modalBody'),
            options: options,
            onChoose: onChoose,
            cancelText: t('cancel'),
            toggle: {
                label: t('multiUseLabel'),
                hint: buildMultiUseHint(config),
                checked: !(config && config.OneUseDefault !== false)
            },
            party: partyAllowed,
            datePicker: {
                min: toLocalDatetimeValue(minDate),
                max: toLocalDatetimeValue(maxDate),
                value: toLocalDatetimeValue(defaultDate),
                maxHours: maxHours
            }
        });
    }

    function buildMultiUseHint(config) {
        var hint = t('multiUseHint');
        var limit = config ? parseInt(config.MaxConcurrentViewers, 10) : NaN;
        if (Number.isFinite(limit) && limit > 0) {
            hint += ' ' + t('multiUseLimit').replace('{count}', limit);
        }

        return hint;
    }

    function copyTextWhenReady(textPromise) {
        if (navigator.clipboard && navigator.clipboard.write && window.ClipboardItem && window.Blob) {
            try {
                var blobPromise = Promise.resolve(textPromise).then(function (text) {
                    return new Blob([text], { type: 'text/plain' });
                });
                return navigator.clipboard.write([
                    new ClipboardItem({ 'text/plain': blobPromise })
                ]).then(function () {
                    return true;
                }).catch(function () {
                    return Promise.resolve(textPromise).then(copyText);
                });
            } catch (error) {
                return Promise.resolve(textPromise).then(copyText);
            }
        }

        return Promise.resolve(textPromise).then(copyText);
    }

    function copyText(text) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            return navigator.clipboard.writeText(text).then(function () {
                return true;
            }).catch(function () {
                return fallbackCopy(text);
            });
        }

        return Promise.resolve(fallbackCopy(text));
    }

    /**
     * Shows a message as one of jellyfin-web's own toasts, in its own container, so
     * ours stack with Jellyfin's instead of being drawn on top of them. A guest
     * joining a party gets "SyncPlay enabled" from Jellyfin and "You joined the
     * watch party" from us at the same moment, and two containers in the same
     * corner made the two unreadable.
     */
    function notify(message) {
        var toast = document.createElement('div');
        toast.className = 'toast';
        toast.textContent = message;
        getToastContainer().appendChild(toast);
        window.setTimeout(function () {
            toast.classList.add('toastVisible');
        }, 30);
        window.setTimeout(function () {
            toast.classList.add('toastHide');
            window.setTimeout(function () {
                var parent = toast.parentNode;
                if (parent) {
                    parent.removeChild(toast);
                }
                if (parent && parent === toastHost && !parent.firstChild) {
                    dropToastHost();
                }
            }, 300);
        }, 3600);
    }

    function findJellyfinToastContainer() {
        var nodes = document.querySelectorAll('.toastContainer');
        for (var i = 0; i < nodes.length; i++) {
            if (nodes[i] !== toastHost) {
                return nodes[i];
            }
        }
        return null;
    }

    function getToastContainer() {
        var native = findJellyfinToastContainer();
        if (native) {
            return native;
        }

        if (!toastHost || !toastHost.isConnected) {
            toastHost = document.createElement('div');
            toastHost.className = 'toastContainer';
            document.body.appendChild(toastHost);
            watchForJellyfinToastContainer();
        }
        return toastHost;
    }

    /**
     * jellyfin-web creates its container the first time it shows a toast and keeps
     * using that one. If ours came first, Jellyfin's toasts would land in a second
     * container right on top of it, so ours moves into Jellyfin's as soon as it
     * appears.
     */
    function watchForJellyfinToastContainer() {
        if (toastHostObserver || typeof MutationObserver === 'undefined') {
            return;
        }

        toastHostObserver = new MutationObserver(function () {
            var native = findJellyfinToastContainer();
            if (!native || !toastHost) {
                return;
            }

            // Ours are older, so they go first, in the order they were shown.
            var anchor = native.firstChild;
            while (toastHost.firstChild) {
                native.insertBefore(toastHost.firstChild, anchor);
            }
            dropToastHost();
        });
        toastHostObserver.observe(document.body, { childList: true });
    }

    function dropToastHost() {
        if (toastHostObserver) {
            toastHostObserver.disconnect();
            toastHostObserver = null;
        }
        if (toastHost && toastHost.parentNode) {
            toastHost.parentNode.removeChild(toastHost);
        }
        toastHost = null;
    }

    function showShareResult(shareUrl, copied, multiUse, watchParty) {
        ensureShareLinksUi();
        var body = document.createElement('div');
        var note = document.createElement('p');
        note.className = 'sharelinks-note';
        note.textContent = copied
            ? t('copiedNote')
            : t('notCopiedNote');
        body.appendChild(note);

        if (watchParty) {
            var partyNote = document.createElement('p');
            partyNote.className = 'sharelinks-note';
            partyNote.textContent = t('resultPartyNote');
            body.appendChild(partyNote);
        }

        if (multiUse) {
            var multiUseNote = document.createElement('p');
            multiUseNote.className = 'sharelinks-note';
            multiUseNote.textContent = t('resultMultiUseNote');
            body.appendChild(multiUseNote);
        }

        var urlBox = document.createElement('textarea');
        urlBox.className = 'sharelinks-url';
        urlBox.readOnly = true;
        urlBox.value = shareUrl;
        body.appendChild(urlBox);

        openModalElement({
            title: watchParty && copied ? t('resultPartyTitle') : (copied ? t('resultCopiedTitle') : t('resultCreatedTitle')),
            bodyElement: body,
            actions: [
                {
                    label: t('copy'),
                    primary: true,
                    handler: function () {
                        return copyText(shareUrl).then(function (ok) {
                            if (ok) {
                                notify(t('toastCopied'));
                            } else {
                                urlBox.focus();
                                urlBox.select();
                                notify(t('toastManual'));
                            }
                            return ok;
                        });
                    }
                },
                {
                    label: t('done'),
                    close: true
                }
            ],
            onOpen: function () {
                urlBox.focus();
                urlBox.select();
            }
        });
    }

    function openModal(settings) {
        var body = document.createElement('div');
        var text = document.createElement('p');
        text.className = 'sharelinks-note';
        text.textContent = settings.body;
        body.appendChild(text);

        var grid = document.createElement('div');
        grid.className = 'sharelinks-duration-grid';
        body.appendChild(grid);

        var dateInput = null;
        if (settings.datePicker) {
            var dateRow = document.createElement('div');
            dateRow.className = 'sharelinks-date-row';

            var dateLabel = document.createElement('label');
            dateLabel.className = 'sharelinks-date-label';
            dateLabel.textContent = t('dateLabel');

            dateInput = document.createElement('input');
            dateInput.type = 'datetime-local';
            dateInput.className = 'sharelinks-date-input';
            dateInput.min = settings.datePicker.min;
            dateInput.max = settings.datePicker.max;
            dateInput.value = settings.datePicker.value;

            dateLabel.setAttribute('for', 'sharelinksExpiryDate');
            dateInput.id = 'sharelinksExpiryDate';

            dateRow.appendChild(dateLabel);
            dateRow.appendChild(dateInput);
            body.appendChild(dateRow);
        }

        var toggleInput = null;
        if (settings.toggle) {
            toggleInput = appendToggle(body, settings.toggle);
        }

        var partyInput = null;
        var hostOnlyInput = null;
        if (settings.party) {
            partyInput = appendToggle(body, {
                label: t('watchPartyLabel'),
                hint: t('watchPartyHint'),
                checked: false
            });
            hostOnlyInput = appendToggle(body, {
                label: t('hostOnlyLabel'),
                hint: t('hostOnlyHint'),
                checked: true,
                nested: true
            });

            var partyHint = partyInput.closest('label').querySelector('.sharelinks-toggle-hint');
            var syncParty = function () {
                hostOnlyInput.disabled = !partyInput.checked;
                hostOnlyInput.closest('label').style.opacity = partyInput.checked ? '1' : '.45';
                // A single-use party is a party for one guest. Say so, rather than
                // promise "everyone" a link that only the first person can open.
                if (partyHint) {
                    partyHint.textContent = t(toggleChecked() || !toggleInput ? 'watchPartyHint' : 'watchPartyHintSingle');
                }
            };

            // Most parties are for several people, so turning one on turns the
            // link multi-use too. It can still be unticked for a party of two.
            partyInput.addEventListener('change', function () {
                if (partyInput.checked && toggleInput) {
                    toggleInput.checked = true;
                }

                syncParty();
            });
            if (toggleInput) {
                toggleInput.addEventListener('change', syncParty);
            }

            syncParty();
        }

        function toggleChecked() {
            return !!(toggleInput && toggleInput.checked);
        }

        function partyChoice() {
            return {
                enabled: !!(partyInput && partyInput.checked),
                hostOnly: !!(hostOnlyInput && hostOnlyInput.checked)
            };
        }

        return new Promise(function (resolve) {
            var modal;
            var actions = [];

            if (settings.datePicker) {
                actions.push({
                    label: t('create'),
                    primary: true,
                    handler: function () {
                        var raw = dateInput && dateInput.value;
                        if (!raw) {
                            notify(t('pickDateFirst'));
                            return;
                        }

                        var target = new Date(raw);
                        if (isNaN(target.getTime())) {
                            notify(t('dateInvalid'));
                            return;
                        }

                        var hours = Math.ceil((target.getTime() - Date.now()) / 3600000);
                        if (hours < 1) {
                            notify(t('pickFuture'));
                            return;
                        }

                        if (settings.datePicker.maxHours && hours > settings.datePicker.maxHours) {
                            hours = settings.datePicker.maxHours;
                        }

                        if (modal) {
                            modal.close();
                        }
                        resolve(settings.onChoose ? settings.onChoose(hours, toggleChecked(), partyChoice()) : hours);
                    }
                });
            }

            actions.push({
                label: settings.cancelText || t('cancel'),
                close: true,
                handler: function () {
                    resolve(null);
                }
            });

            modal = openModalElement({
                title: settings.title,
                bodyElement: body,
                actions: actions,
                onDismiss: function () {
                    resolve(null);
                }
            });

            settings.options.forEach(function (option) {
                var button = document.createElement('button');
                button.type = 'button';
                button.className = 'sharelinks-duration-button';
                button.textContent = option.label;

                button.addEventListener('click', function () {
                    modal.close();
                    if (settings.onChoose) {
                        resolve(settings.onChoose(option.hours, toggleChecked(), partyChoice()));
                    } else {
                        resolve(option.hours);
                    }
                });
                grid.appendChild(button);
            });
        });
    }

    function appendToggle(container, toggle) {
        var row = document.createElement('label');
        row.className = toggle.nested ? 'sharelinks-toggle-row is-nested' : 'sharelinks-toggle-row';

        var input = document.createElement('input');
        input.type = 'checkbox';
        input.className = 'sharelinks-toggle-input';
        input.checked = !!toggle.checked;

        var text = document.createElement('span');
        text.className = 'sharelinks-toggle-text';

        var label = document.createElement('span');
        label.className = 'sharelinks-toggle-label';
        label.textContent = toggle.label;
        text.appendChild(label);

        if (toggle.hint) {
            var hint = document.createElement('span');
            hint.className = 'sharelinks-toggle-hint';
            hint.textContent = toggle.hint;
            text.appendChild(hint);
        }

        row.appendChild(input);
        row.appendChild(text);
        container.appendChild(row);
        return input;
    }

    function openModalElement(settings) {
        ensureShareLinksUi();
        var closed = false;
        var overlay = document.createElement('div');
        overlay.className = 'sharelinks-overlay';
        overlay.setAttribute('role', 'presentation');

        var dialog = document.createElement('div');
        dialog.className = 'sharelinks-dialog';
        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-modal', 'true');
        dialog.setAttribute('aria-label', settings.title);
        overlay.appendChild(dialog);

        var title = document.createElement('h3');
        title.className = 'sharelinks-title';
        title.textContent = settings.title;
        dialog.appendChild(title);

        dialog.appendChild(settings.bodyElement);

        var actions = document.createElement('div');
        actions.className = 'sharelinks-actions';
        dialog.appendChild(actions);

        function close() {
            if (closed) {
                return;
            }
            closed = true;
            overlay.classList.remove('is-visible');
            window.setTimeout(function () {
                overlay.remove();
            }, 160);
        }

        (settings.actions || []).forEach(function (action) {
            var button = document.createElement('button');
            button.type = 'button';
            button.className = action.primary ? 'sharelinks-action primary' : 'sharelinks-action';
            button.textContent = action.label;
            button.addEventListener('click', function () {
                var result = action.handler ? action.handler() : null;
                Promise.resolve(result).finally(function () {
                    if (action.close) {
                        close();
                    }
                });
            });
            actions.appendChild(button);
        });

        overlay.addEventListener('click', function (event) {
            if (event.target === overlay) {
                close();
                if (settings.onDismiss) {
                    settings.onDismiss();
                }
            }
        });
        document.addEventListener('keydown', function onKeyDown(event) {
            if (event.key === 'Escape' && !closed) {
                document.removeEventListener('keydown', onKeyDown, true);
                close();
                if (settings.onDismiss) {
                    settings.onDismiss();
                }
            }
        }, true);

        document.body.appendChild(overlay);
        window.setTimeout(function () {
            overlay.classList.add('is-visible');
            var firstButton = overlay.querySelector('button:not([disabled])');
            if (firstButton) {
                firstButton.focus();
            }
            if (settings.onOpen) {
                settings.onOpen();
            }
        }, 20);

        return { close: close, element: overlay };
    }

    function ensureShareLinksUi() {
        if (document.getElementById('ShareLinksUiStyle')) {
            return;
        }

        var style = document.createElement('style');
        style.id = 'ShareLinksUiStyle';
        style.textContent = [
            // QtWebEngine 5.15 uses Chromium 83, which drops the inset shorthand.
            '.sharelinks-overlay{position:fixed;top:0;right:0;bottom:0;left:0;z-index:999999;background:rgba(0,0,0,.58);'
                + 'display:flex;align-items:center;justify-content:center;padding:24px;opacity:0;transition:opacity .16s ease;}',
            '.sharelinks-overlay.is-visible{opacity:1;}',
            '.sharelinks-dialog{width:min(520px,100%);max-height:calc(100vh - 48px);overflow-y:auto;box-sizing:border-box;background:var(--background-color,#202020);color:var(--text-color,#fff);box-shadow:0 18px 60px rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.12);border-radius:8px;padding:22px;}',
            '.sharelinks-title{font-size:1.25rem;line-height:1.3;margin:0 0 14px;font-weight:600;}',
            '.sharelinks-note{margin:0 0 16px;color:var(--text-secondary-color,#cfcfcf);line-height:1.45;}',
            '.sharelinks-duration-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:4px;}',
            '.sharelinks-duration-button,.sharelinks-action{border:0;border-radius:6px;background:rgba(255,255,255,.12);color:inherit;padding:10px 12px;min-height:42px;cursor:pointer;font:inherit;}',
            '.sharelinks-duration-button:hover:not(:disabled),.sharelinks-action:hover{background:rgba(255,255,255,.18);}',
            '.sharelinks-duration-button:disabled{opacity:.35;cursor:not-allowed;}',
            '.sharelinks-actions{display:flex;gap:10px;justify-content:flex-end;margin-top:18px;}',
            '.sharelinks-action.primary{background:var(--theme-primary-color,#00a4dc);color:#fff;}',
            '.sharelinks-url{width:100%;min-height:88px;box-sizing:border-box;border:1px solid rgba(255,255,255,.2);border-radius:6px;background:rgba(0,0,0,.18);color:inherit;padding:10px;font:inherit;resize:vertical;}',
            '.sharelinks-date-row{margin-top:18px;display:flex;flex-direction:column;gap:8px;}',
            '.sharelinks-date-label{color:var(--text-secondary-color,#cfcfcf);font-size:.92rem;line-height:1.4;}',
            '.sharelinks-date-input{width:100%;box-sizing:border-box;border:1px solid rgba(255,255,255,.2);border-radius:6px;background:rgba(0,0,0,.18);color:inherit;padding:10px 12px;min-height:42px;font:inherit;color-scheme:dark;}',
            '.sharelinks-toggle-row{display:flex;align-items:flex-start;gap:10px;margin-top:18px;padding-top:16px;border-top:1px solid rgba(255,255,255,.12);cursor:pointer;}',
            '.sharelinks-toggle-row.is-nested{margin-top:10px;padding-top:0;border-top:0;padding-left:28px;}',
            '.sharelinks-toggle-input{margin:2px 0 0;width:18px;height:18px;flex:0 0 auto;accent-color:var(--theme-primary-color,#00a4dc);cursor:pointer;}',
            '.sharelinks-toggle-text{display:flex;flex-direction:column;gap:4px;}',
            '.sharelinks-toggle-label{line-height:1.35;}',
            '.sharelinks-toggle-hint{color:var(--text-secondary-color,#cfcfcf);font-size:.88rem;line-height:1.4;}',
            '@media (max-width:520px){.sharelinks-duration-grid{grid-template-columns:repeat(2,minmax(0,1fr));}.sharelinks-dialog{padding:18px;}.sharelinks-actions{justify-content:stretch;}.sharelinks-action{flex:1;}}'
        ].join('');
        document.head.appendChild(style);
    }

    function fallbackCopy(text) {
        var textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', 'readonly');
        textarea.style.position = 'fixed';
        textarea.style.top = '-1000px';
        textarea.style.left = '-1000px';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        var copied = false;
        try {
            copied = document.execCommand('copy');
        } catch (error) {
            copied = false;
        }
        textarea.remove();
        return copied;
    }

    function clampPositiveInteger(value, fallback) {
        var parsed = parseInt(value, 10);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
    }

    function extractErrorMessage(error, fallback) {
        if (!error) {
            return fallback;
        }

        if (typeof error === 'string') {
            return error;
        }

        if (error.responseJSON && error.responseJSON.error) {
            return error.responseJSON.error;
        }

        if (error.responseText) {
            return error.responseText;
        }

        if (error.message) {
            return error.message;
        }

        return fallback;
    }

    start();
})();

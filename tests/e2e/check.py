"""Guest flow checks against a fresh Jellyfin server. See run.sh."""
import json
import re
import sys
import time
import urllib.error
import urllib.request

BASE = sys.argv[1]
PLUGIN = "68540b76-ee74-436d-85ff-2abc884bbea6"
TICKS = 10_000_000
failures = []


def call(path, token=None, body=None, device="e2e-admin"):
    auth = f'MediaBrowser Client="Jellyfin Web", Device="e2e", DeviceId="{device}", Version="1"'
    if token:
        auth += f', Token="{token}"'
    headers = {"Authorization": auth}
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    request = urllib.request.Request(BASE + path, data=data, headers=headers, method="POST" if body is not None else "GET")
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            text = response.read().decode()
            try:
                return response.status, json.loads(text) if text else None
            except json.JSONDecodeError:
                return response.status, text
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode()
    except (urllib.error.URLError, ConnectionError):
        return 0, None


def check(label, ok, detail=""):
    print(("  ok    " if ok else "  FAIL  ") + label + (f" ({detail})" if detail and not ok else ""))
    if not ok:
        failures.append(label)


def wait(predicate, seconds=180):
    deadline = time.time() + seconds
    while time.time() < deadline:
        result = predicate()
        if result:
            return result
        time.sleep(2)
    raise SystemExit("timed out waiting for the server")


# Setup wizard, admin, library.
wait(lambda: call("/Startup/Configuration")[0] == 200)
call("/Startup/Configuration", body={"UICulture": "en-US", "MetadataCountryCode": "US", "PreferredMetadataLanguage": "en"})
call("/Startup/User")
call("/Startup/User", body={"Name": "admin", "Password": "admin"})
call("/Startup/Complete", body={})


def sign_in():
    status, body = call("/Users/AuthenticateByName", body={"Username": "admin", "Pw": "admin"})
    return body.get("AccessToken") if isinstance(body, dict) else None


admin = wait(sign_in)


def add_library():
    status, body = call("/Library/VirtualFolders?name=Shows&collectionType=tvshows&refreshLibrary=true", admin,
                        {"LibraryOptions": {"PathInfos": [{"Path": "/media/Shows"}], "EnableRealtimeMonitor": False,
                                            "MetadataSavers": [], "TypeOptions": []}})
    if status != 204:
        print(f"  adding the library: {status} {str(body)[:200]}")
    return status == 204


wait(add_library)


attempts = [0]


def library():
    status, body = call("/Items?Recursive=true&IncludeItemTypes=Series,Season,Episode", admin)
    items = body.get("Items", []) if isinstance(body, dict) else []
    if sum(1 for i in items if i["Type"] == "Episode") == 4:
        return items
    # A scan started while the server was still starting up can come to nothing.
    attempts[0] += 1
    if attempts[0] % 10 == 0:
        call("/Library/Refresh", admin, {})
    return None


items = wait(library)
series = next(i for i in items if i["Type"] == "Series")
season1 = next(i for i in items if i["Type"] == "Season" and i["Name"].endswith("1"))
episodes = sorted((i for i in items if i["Type"] == "Episode"), key=lambda i: i["Name"])
s1e1, s1e2, s2e1, s2e2 = episodes
names = {i["Id"]: i["Name"] for i in items}


def configure(**settings):
    config = call(f"/Plugins/{PLUGIN}/Configuration", admin)[1]
    config.update(settings)
    call(f"/Plugins/{PLUGIN}/Configuration", admin, config)


def guest(item_id, one_use=True):
    status, created = call("/ShareLinks/Admin/Create", admin, {"ItemId": item_id, "ExpiryHours": 1, "OneUse": one_use})
    if status != 200:
        raise SystemExit(f"could not create a share: {status} {created}")
    token = re.search(r"[?&]t=([^&]+)", created["ShareUrl"]).group(1)
    status, page = call(f"/ShareLinks/Redeem?t={token}&go=1")
    access = json.loads(re.search(r'const accessToken = ("[^"]+");', page).group(1))
    device = json.loads(re.search(r'const deviceId = ("[^"]+");', page).group(1))
    return lambda path, body=None: call(path, access, body, device)


# The request the web client makes before it plays an episode (playbackmanager getEpisodes).
PLAY = "IsVirtualUnaired=false&IsMissing=false&Fields=Chapters,MediaSources&limit=100&startItemId="


def listed(response):
    status, body = response
    return [names.get(i["Id"], i["Id"]) for i in body["Items"]] if status == 200 and isinstance(body, dict) else status


print(" season share (#34)")
g = guest(season1["Id"])
got = listed(g(f"/Shows/{series['Id']}/Episodes?{PLAY}{s1e1['Id']}"))
check("playing an episode lists the season's episodes", got == [s1e1["Name"], s1e2["Name"]], got)
got = listed(g(f"/Shows/{series['Id']}/Episodes?SeasonId={season1['Id']}"))
check("the season page lists its episodes", got == [s1e1["Name"], s1e2["Name"]], got)
check("the series stays out of reach", g(f"/Items/{series['Id']}")[0] == 404)
check("the other season stays out of reach", g(f"/Items/{s2e1['Id']}")[0] == 404)
check("the episode plays", g(f"/Items/{s1e2['Id']}/PlaybackInfo", {})[0] == 200)

print(" episode share (#34)")
g = guest(s2e1["Id"])
got = listed(g(f"/Shows/{series['Id']}/Episodes?{PLAY}{s2e1['Id']}"))
check("playing it lists that episode only", got == [s2e1["Name"]], got)
got = listed(g(f"/Shows/{series['Id']}/Episodes?SeasonId={s2e1['SeasonId']}"))
check("its season lists that episode only", got == [s2e1["Name"]], got)
check("the season stays out of reach", g(f"/Items/{s2e1['SeasonId']}")[0] == 404)
check("the episode plays", g(f"/Items/{s2e1['Id']}/PlaybackInfo", {})[0] == 200)

print(" series share")
g = guest(series["Id"])
got = listed(g(f"/Shows/{series['Id']}/Episodes?{PLAY}{s1e1['Id']}"))
check("playing lists every episode", got == [e["Name"] for e in episodes], got)


def watch(g, item):
    g("/Sessions/Playing", {"ItemId": item, "PositionTicks": 0, "PlayMethod": "DirectPlay"})
    g("/Sessions/Playing/Progress", {"ItemId": item, "PositionTicks": 30 * TICKS, "PlayMethod": "DirectPlay"})
    g("/Sessions/Playing/Stopped", {"ItemId": item, "PositionTicks": 30 * TICKS})
    return g(f"/Items/{item}")[1]["UserData"]


print(" guest watch progress (#33)")
configure(SaveGuestPlaybackProgress=False)
data = watch(guest(series["Id"], one_use=False), s1e1["Id"])
check("nothing is left behind by default",
      data["PlaybackPositionTicks"] == 0 and not data["Played"] and data["PlayCount"] == 0, data)
configure(SaveGuestPlaybackProgress=True)
data = watch(guest(series["Id"], one_use=False), s1e2["Id"])
check("progress is kept with the setting on", data["PlayCount"] > 0, data)
configure(SaveGuestPlaybackProgress=False)

if failures:
    raise SystemExit(f"{len(failures)} check(s) failed")

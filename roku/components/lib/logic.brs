' PillTime display logic for Roku. Pure functions: no nodes, no network, no
' registry, so they run under the @rokucommunity/brs interpreter in tests.
' Mirrors app/lib/schedule.js (getUnits, unitLabel, unitStatus) and
' app/lib/format.js (formatWhen, formatClock, formatRelative), and the card
' text of tv/tv.js card().
'
' Times are whole seconds since the Unix epoch (UTC). 32-bit integers hold
' them until 2038.

' ---------- calendar arithmetic (proleptic Gregorian, no roDateTime) ----------

' Days since 1970-01-01 for a civil date. Month is 1-based.
function PT_DaysFromCivil(y as integer, mo as integer, d as integer) as integer
    if mo <= 2 then y = y - 1
    era = Int(y / 400)
    yoe = y - era * 400
    if mo > 2 then mp = mo - 3 else mp = mo + 9
    doy = Int((153 * mp + 2) / 5) + d - 1
    doe = yoe * 365 + Int(yoe / 4) - Int(yoe / 100) + doy
    return era * 146097 + doe - 719468
end function

' Civil date for days since 1970-01-01: { y, m, d, wd } with wd 0 = Sunday.
function PT_CivilFromDays(z as integer) as object
    wd = (z + 4) mod 7
    if wd < 0 then wd = wd + 7
    z = z + 719468
    era = Int(z / 146097)
    doe = z - era * 146097
    yoe = Int((doe - Int(doe / 1460) + Int(doe / 36524) - Int(doe / 146096)) / 365)
    y = yoe + era * 400
    doy = doe - (365 * yoe + Int(yoe / 4) - Int(yoe / 100))
    mp = Int((5 * doy + 2) / 153)
    d = doy - Int((153 * mp + 2) / 5) + 1
    if mp < 10 then mo = mp + 3 else mo = mp - 9
    if mo <= 2 then y = y + 1
    return { y: y, m: mo, d: d, wd: wd }
end function

' Day of week (0 = Sunday) of a civil date.
function PT_Weekday(y as integer, mo as integer, d as integer) as integer
    return PT_CivilFromDays(PT_DaysFromCivil(y, mo, d)).wd
end function

' Day of month of the n-th Sunday (n >= 1) of a month.
function PT_NthSunday(y as integer, mo as integer, n as integer) as integer
    first = PT_Weekday(y, mo, 1)
    return 1 + ((7 - first) mod 7) + (n - 1) * 7
end function

function PT_LastSunday(y as integer, mo as integer) as integer
    if mo = 12 then
        lastDay = 31
    else
        lastDay = PT_DaysFromCivil(y, mo + 1, 1) - PT_DaysFromCivil(y, mo, 1)
    end if
    return lastDay - PT_Weekday(y, mo, lastDay)
end function

' "2026-11-08T13:00:00.000Z" -> seconds, or invalid. Accepts Z or +hh:mm.
function PT_ParseIso(s as dynamic) as dynamic
    if type(s) <> "String" and type(s) <> "roString" then return invalid
    re = CreateObject("roRegex", "^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)(?::(\d\d)(?:\.\d+)?)?(Z|[+-]\d\d:?\d\d)?$", "")
    p = re.Match(s)
    if p.Count() = 0 then return invalid
    days = PT_DaysFromCivil(p[1].ToInt(), p[2].ToInt(), p[3].ToInt())
    secs = 0
    if p.Count() > 6 and p[6] <> "" then secs = p[6].ToInt()
    t = days * 86400 + p[4].ToInt() * 3600 + p[5].ToInt() * 60 + secs
    if p.Count() > 7 and p[7] <> "" and p[7] <> "Z" then
        z = p[7].Replace(":", "")
        off = Mid(z, 2, 2).ToInt() * 3600 + Mid(z, 4, 2).ToInt() * 60
        if Left(z, 1) = "+" then t = t - off else t = t + off
    end if
    return t
end function

' ---------- time zones ----------
' Roku has no IANA time-zone database for apps: roDateTime.ToLocalTime() only
' converts to the Roku's own zone setting. So the zones a household is likely
' to use are built in here, with their current daylight-saving rules. A zone
' not in this table falls back to the Roku's own time zone, and the footer
' says so.

function PT_ZoneTable() as object
    if m.ptZoneTable <> invalid then return m.ptZoneTable
    us = "us"
    eu = "eu"
    no = ""
    m.ptZoneTable = {
        "America/New_York": [-300, us], "America/Detroit": [-300, us], "America/Toronto": [-300, us],
        "America/Indiana/Indianapolis": [-300, us], "America/Kentucky/Louisville": [-300, us],
        "US/Eastern": [-300, us], "Canada/Eastern": [-300, us],
        "America/Chicago": [-360, us], "America/Winnipeg": [-360, us], "US/Central": [-360, us], "Canada/Central": [-360, us],
        "America/Denver": [-420, us], "America/Boise": [-420, us], "America/Edmonton": [-420, us],
        "US/Mountain": [-420, us], "Canada/Mountain": [-420, us],
        "America/Phoenix": [-420, no], "US/Arizona": [-420, no],
        "America/Los_Angeles": [-480, us], "America/Vancouver": [-480, us], "US/Pacific": [-480, us], "Canada/Pacific": [-480, us],
        "America/Anchorage": [-540, us], "US/Alaska": [-540, us],
        "Pacific/Honolulu": [-600, no], "US/Hawaii": [-600, no],
        "America/Halifax": [-240, us], "Canada/Atlantic": [-240, us],
        "America/St_Johns": [-210, us], "Canada/Newfoundland": [-210, us],
        "America/Puerto_Rico": [-240, no], "US/Puerto Rico": [-240, no],
        "UTC": [0, no], "Etc/UTC": [0, no], "GMT": [0, no], "Etc/GMT": [0, no],
        "Europe/London": [0, eu], "Europe/Dublin": [0, eu], "Europe/Lisbon": [0, eu],
        "Europe/Paris": [60, eu], "Europe/Berlin": [60, eu], "Europe/Madrid": [60, eu], "Europe/Rome": [60, eu],
        "Europe/Amsterdam": [60, eu], "Europe/Brussels": [60, eu], "Europe/Vienna": [60, eu],
        "Europe/Zurich": [60, eu], "Europe/Stockholm": [60, eu], "Europe/Oslo": [60, eu],
        "Europe/Copenhagen": [60, eu], "Europe/Prague": [60, eu], "Europe/Warsaw": [60, eu],
        "Europe/Budapest": [60, eu], "Europe/Luxembourg": [60, eu],
        "Europe/Athens": [120, eu], "Europe/Helsinki": [120, eu], "Europe/Kyiv": [120, eu],
        "Europe/Kiev": [120, eu], "Europe/Bucharest": [120, eu], "Europe/Sofia": [120, eu],
        "Asia/Tokyo": [540, no], "Asia/Kolkata": [330, no], "Asia/Singapore": [480, no], "Asia/Shanghai": [480, no]
    }
    return m.ptZoneTable
end function

' True if the zone is built in.
function PT_KnownZone(tz as dynamic) as boolean
    if type(tz) <> "String" and type(tz) <> "roString" then return false
    return PT_ZoneTable().DoesExist(tz)
end function

' Offset in seconds of tz from UTC at instant t, or invalid if not built in.
function PT_TzOffset(t as integer, tz as dynamic) as dynamic
    if not PT_KnownZone(tz) then return invalid
    z = PT_ZoneTable()[tz]
    std = z[0] * 60
    rule = z[1]
    if rule = "" then return std
    y = PT_CivilFromDays((t + std) \ 86400).y
    if rule = "us" then
        ' Second Sunday of March 2:00 standard time to first Sunday of
        ' November 2:00 daylight time (US and Canada since 2007).
        startT = PT_DaysFromCivil(y, 3, PT_NthSunday(y, 3, 2)) * 86400 + 7200 - std
        endT = PT_DaysFromCivil(y, 11, PT_NthSunday(y, 11, 1)) * 86400 + 7200 - (std + 3600)
    else
        ' EU: last Sunday of March to last Sunday of October, 01:00 UTC.
        startT = PT_DaysFromCivil(y, 3, PT_LastSunday(y, 3)) * 86400 + 3600
        endT = PT_DaysFromCivil(y, 10, PT_LastSunday(y, 10)) * 86400 + 3600
    end if
    if t >= startT and t < endT then return std + 3600
    return std
end function

' Wall-clock parts of instant t: { y, m, d, h, mi, wd }.
' tz is an IANA name; an unknown zone (or "") uses the Roku's own time zone.
function PT_Parts(t as integer, tz as dynamic) as object
    off = PT_TzOffset(t, tz)
    if off = invalid then
        ' The Roku's own zone. roDateTime is not available in every test
        ' interpreter, so fall back to UTC there.
        dt = CreateObject("roDateTime")
        if dt <> invalid then
            dt.FromSeconds(t)
            dt.ToLocalTime()
            localSecs = dt.AsSeconds()
            off = localSecs - t
        else
            off = 0
        end if
    end if
    lt = t + off
    days = lt \ 86400
    rest = lt - days * 86400
    c = PT_CivilFromDays(days)
    c.h = Int(rest / 3600)
    c.mi = Int((rest - c.h * 3600) / 60)
    return c
end function

' ---------- formatting (app/lib/format.js) ----------

function PT_Pad2(n as integer) as string
    if n < 10 then return "0" + n.ToStr()
    return n.ToStr()
end function

' (14, 5) -> "2:05 PM", (0, 0) -> "12:00 AM"
function PT_Hm12(h as integer, mi as integer) as string
    h12 = h mod 12
    if h12 = 0 then h12 = 12
    if h < 12 then ampm = " AM" else ampm = " PM"
    return h12.ToStr() + ":" + PT_Pad2(mi) + ampm
end function

function PT_FormatClock(t as integer, tz as dynamic) as string
    p = PT_Parts(t, tz)
    return PT_Hm12(p.h, p.mi)
end function

' "Today 2:00 PM", "Tomorrow 8:00 AM", "Yesterday 10:10 PM", "Mon 11/9 8:00 AM"
function PT_FormatWhen(t as dynamic, now as integer, tz as dynamic) as string
    if t = invalid then return "—"
    p = PT_Parts(t, tz)
    n = PT_Parts(now, tz)
    hm = PT_Hm12(p.h, p.mi)
    diff = PT_DaysFromCivil(p.y, p.m, p.d) - PT_DaysFromCivil(n.y, n.m, n.d)
    if diff = 0 then return "Today " + hm
    if diff = 1 then return "Tomorrow " + hm
    if diff = -1 then return "Yesterday " + hm
    names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
    return names[p.wd] + " " + p.m.ToStr() + "/" + p.d.ToStr() + " " + hm
end function

' "in 2 h 5 min", "35 min ago", "now" (rounds like JS Math.round)
function PT_FormatRelative(t as dynamic, now as integer) as string
    if t = invalid then return ""
    mins = Int((t - now) / 60 + 0.5)
    a = Abs(mins)
    if a < 1 then return "now"
    h = Int(a / 60)
    rm = a - h * 60
    if h > 0 then
        text = h.ToStr() + " h"
        if rm > 0 then text = text + " " + rm.ToStr() + " min"
    else
        text = rm.ToStr() + " min"
    end if
    if mins > 0 then return "in " + text
    return text + " ago"
end function

' ---------- units and status (app/lib/schedule.js) ----------

' Meds that share a `group` are one unit with one timer.
function PT_GetUnits(state as object) as object
    units = []
    byId = {}
    if state = invalid or type(state.meds) <> "roArray" then return units
    for each med in state.meds
        id = med.id
        if med.group <> invalid and med.group <> "" then id = med.group
        if not byId.DoesExist(id) then
            u = { id: id, meds: [] }
            byId[id] = u
            units.Push(u)
        end if
        byId[id].meds.Push(med)
    end for
    return units
end function

function PT_UnitLabel(unit as object) as string
    s = ""
    for each med in unit.meds
        if s <> "" then s = s + " + "
        if med.name <> invalid then s = s + med.name else s = s + "?"
    end for
    return s
end function

' { level: "due"|"soon"|"ok"|"unknown", nextDue, lastGiven, lastBy }
function PT_UnitStatus(unit as object, now as integer, soonMinutes = 30 as integer) as object
    nextDue = invalid
    lastAt = invalid
    lastBy = invalid
    for each med in unit.meds
        nd = PT_ParseIso(med.next_due)
        if nd <> invalid and (nextDue = invalid or nd < nextDue) then nextDue = nd
        if type(med.last_given) = "roAssociativeArray" then
            lg = PT_ParseIso(med.last_given.at)
            if lg <> invalid and (lastAt = invalid or lg > lastAt) then
                lastAt = lg
                lastBy = med.last_given.by
            end if
        end if
    end for
    if nextDue = invalid then
        level = "unknown"
    else if now >= nextDue then
        level = "due"
    else if nextDue - now <= soonMinutes * 60 then
        level = "soon"
    else
        level = "ok"
    end if
    return { level: level, nextDue: nextDue, lastGiven: lastAt, lastBy: lastBy }
end function

' Everything a card shows, as text (tv/tv.js card()).
function PT_CardModel(unit as object, now as integer, tz as dynamic) as object
    st = PT_UnitStatus(unit, now)
    due = st.level = "due"
    pct = 0
    if st.nextDue <> invalid and st.lastGiven <> invalid and st.nextDue > st.lastGiven then
        pct = (now - st.lastGiven) * 100.0 / (st.nextDue - st.lastGiven)
        if pct < 0 then pct = 0
        if pct > 100 then pct = 100
    else if due then
        pct = 100
    end if

    dayText = "Not logged yet"
    countText = ""
    timeText = "—"
    if st.nextDue <> invalid then
        timeText = PT_FormatClock(st.nextDue, tz)
        rel = PT_FormatRelative(st.nextDue, now)
        if due then
            if rel = "now" then
                dayText = "Due now"
                countText = "Due now"
            else
                dayText = "Overdue"
                countText = "Overdue by " + Left(rel, Len(rel) - 4)
            end if
        else
            day = PT_FormatWhen(st.nextDue, now, tz)
            day = Left(day, Len(day) - Len(timeText) - 1)
            if day = "Today" or day = "Tomorrow" or day = "Yesterday" then day = LCase(day)
            dayText = "Due " + day
            countText = rel
        end if
    end if

    if st.lastGiven = invalid then
        givenText = "Never given"
    else
        who = "unknown"
        if st.lastBy <> invalid and st.lastBy <> "" then who = st.lastBy
        givenText = "Given " + PT_FormatClock(st.lastGiven, tz) + " · " + who
    end if

    return {
        id: unit.id, name: PT_UnitLabel(unit), level: st.level,
        dayText: dayText, timeText: timeText, pct: pct,
        givenText: givenText, countText: countText
    }
end function

' Labels of the units that are due now, for the "Due now: …" banner.
function PT_DueLabels(state as object, now as integer) as object
    out = []
    for each u in PT_GetUnits(state)
        if PT_UnitStatus(u, now).level = "due" then out.Push(PT_UnitLabel(u))
    end for
    return out
end function

function PT_Join(items as object, sep as string) as string
    s = ""
    for each x in items
        if s <> "" then s = s + sep
        s = s + x
    end for
    return s
end function

' A short reason if the file is unusable, else "".
function PT_ValidateState(state as dynamic) as string
    if type(state) <> "roAssociativeArray" then return "state.json is not a JSON object"
    if type(state.meds) <> "roArray" or state.meds.Count() = 0 then return "state.json has no meds"
    for each med in state.meds
        if type(med) <> "roAssociativeArray" or med.id = invalid then return "a med has no id"
    end for
    return ""
end function

' ---------- sample data (app/lib/demo.js demoSeed, tv/tv.js makeDemoClient) ----------
' The 6-hour pair comes due 2 minutes after start and the morning med 5
' minutes after. Placeholder names only. timezone "" = the Roku's own zone.

function PT_IsoFromSeconds(t as integer) as string
    days = t \ 86400
    rest = t - days * 86400
    c = PT_CivilFromDays(days)
    h = Int(rest / 3600)
    mi = Int((rest - h * 3600) / 60)
    s = rest - h * 3600 - mi * 60
    return c.y.ToStr() + "-" + PT_Pad2(c.m) + "-" + PT_Pad2(c.d) + "T" + PT_Pad2(h) + ":" + PT_Pad2(mi) + ":" + PT_Pad2(s) + ".000Z"
end function

function PT_DemoState(start as integer) as object
    amGiven = { at: PT_IsoFromSeconds(start - 26 * 3600), by: "Demo" }
    q6Given = { at: PT_IsoFromSeconds(start - 5 * 3600 - 20 * 60), by: "Demo" }
    q6Due = PT_IsoFromSeconds(start + 2 * 60)
    return {
        schema_version: 1,
        timezone: "",
        settings: { tv_repeat_minutes: 30 },
        meds: [
            { id: "am", name: "Morning med (demo)", schedule: { type: "daily", time: "08:00" }, last_given: amGiven, next_due: PT_IsoFromSeconds(start + 5 * 60) },
            { id: "q6a", group: "q6", name: "6-hour med A (demo)", schedule: { type: "interval", hours: 6 }, last_given: q6Given, next_due: q6Due },
            { id: "q6b", group: "q6", name: "6-hour med B (demo)", schedule: { type: "interval", hours: 6 }, last_given: q6Given, next_due: q6Due }
        ]
    }
end function

' ---------- GitHub Contents API (used by FetchTask) ----------

' Request URL for the file. Owner, repo and path come from setup.
function PT_ContentsUrl(owner as string, repo as string, path as string) as string
    if path = "" then path = "state.json"
    return "https://api.github.com/repos/" + owner + "/" + repo + "/contents/" + path
end function

' Same wording as app/lib/github.js explain().
function PT_ExplainStatus(code as integer, reason as dynamic) as string
    if code = 401 then return "GitHub rejected the token (expired or mistyped)."
    if code = 403 then return "The token is not allowed to do this (check its repository permissions)."
    if code = 404 then return "Repository or file not found. Check owner, repo and path, and that the token can access that repo."
    if code <= 0 then
        msg = "Could not reach GitHub"
        if reason <> invalid and reason <> "" then msg = msg + " (" + reason + ")"
        return msg + "."
    end if
    return "GitHub error " + code.ToStr()
end function

' Body of a 200 response -> { state } or { error }.
' The file comes back base64-encoded, with line breaks, in `content`.
function PT_DecodeContents(body as dynamic) as object
    envelope = invalid
    if body <> invalid and body <> "" then envelope = ParseJson(body)
    if type(envelope) <> "roAssociativeArray" or envelope.content = invalid then
        return { error: "GitHub sent an unexpected answer (no file content)." }
    end if
    b64 = CreateObject("roRegex", "\s", "").ReplaceAll(envelope.content, "")
    bytes = CreateObject("roByteArray")
    bytes.FromBase64String(b64)
    state = ParseJson(bytes.ToAsciiString())
    problem = PT_ValidateState(state)
    if problem <> "" then return { error: "state.json: " + problem }
    return { state: state }
end function

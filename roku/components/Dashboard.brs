sub init()
    PT_SetFontSizes({ title: 56, clock: 52, "bannerText": 42, message: 36, status: 26, hint: 26 })
    m.clock = m.top.findNode("clock")
    m.banner = m.top.findNode("banner")
    m.bannerText = m.top.findNode("bannerText")
    m.cards = m.top.findNode("cards")
    m.message = m.top.findNode("message")
    m.status = m.top.findNode("status")
    m.hint = m.top.findNode("hint")
    m.pollTimer = m.top.findNode("pollTimer")
    m.tickTimer = m.top.findNode("tickTimer")
    m.pollTimer.observeField("fire", "poll")
    m.tickTimer.observeField("fire", "render")
    m.state = invalid
    m.lastOk = invalid
    m.lastError = invalid
    m.task = invalid
    m.tickTimer.control = "start"
end sub

function nowSecs() as integer
    return CreateObject("roDateTime").AsSeconds()
end function

function configReady(c as dynamic) as boolean
    if type(c) <> "roAssociativeArray" then return false
    if c.demo = true then return true
    return c.token <> invalid and c.token <> "" and c.owner <> invalid and c.owner <> "" and c.repo <> invalid and c.repo <> ""
end function

sub onConfig()
    m.state = invalid
    m.lastOk = invalid
    m.lastError = invalid
    if m.task <> invalid then
        m.task.unobserveField("result")
        m.task = invalid
    end if
    c = m.top.config
    if configReady(c) and c.demo = true then
        m.state = PT_DemoState(nowSecs())
        m.lastOk = nowSecs()
    end if
    if m.top.running then onRunning()
    render()
end sub

sub onRunning()
    if m.top.running and configReady(m.top.config) then
        if m.top.config.demo <> true then poll()
        m.pollTimer.control = "start"
    else
        m.pollTimer.control = "stop"
    end if
    render()
end sub

sub poll()
    c = m.top.config
    if not configReady(c) or c.demo = true then return
    if m.task <> invalid then return ' previous read still running
    m.task = CreateObject("roSGNode", "FetchTask")
    m.task.config = c
    m.task.observeField("result", "onResult")
    m.task.control = "run"
end sub

sub onResult()
    r = m.task.result
    m.task.unobserveField("result")
    m.task = invalid
    if r.ok = true then
        m.state = r.state
        m.lastOk = nowSecs()
        m.lastError = invalid
    else
        m.lastError = r.error
    end if
    render()
end sub

sub render()
    now = nowSecs()
    c = m.top.config
    tz = ""
    if m.state <> invalid and m.state.timezone <> invalid then tz = m.state.timezone
    m.clock.text = PT_FormatClock(now, tz)
    m.hint.visible = not m.top.saverMode

    m.cards.removeChildrenIndex(m.cards.getChildCount(), 0)
    m.message.text = ""
    dueLabels = []
    if not configReady(c) then
        if m.top.saverMode then
            m.message.text = "PillTime is not set up yet. Open the PillTime channel once and enter the read-only token."
        end if
    else if m.state = invalid then
        if m.lastError <> invalid then m.message.text = m.lastError else m.message.text = "Connecting…"
    else
        units = PT_GetUnits(m.state)
        dueLabels = PT_DueLabels(m.state, now)
        n = units.Count()
        if n = 0 then n = 1
        gap = 40
        w = (1776 - gap * (n - 1)) / n
        x = 0
        for each u in units
            card = m.cards.createChild("UnitCard")
            card.width = w
            card.model = PT_CardModel(u, now, tz)
            card.translation = [x, 0]
            x = x + w + gap
        end for
    end if

    due = dueLabels.Count() > 0
    m.banner.visible = due
    if due then
        m.bannerText.text = "Due now: " + PT_Join(dueLabels, ", ")
        m.cards.translation = [72, 272]
    else
        m.cards.translation = [72, 170]
    end if
    m.top.dueNow = due

    status = ""
    if configReady(c) then
        if c.demo = true then status = "SAMPLE DATA · "
        if m.lastOk <> invalid then
            status = status + "Updated " + PT_FormatRelative(m.lastOk, now)
        else if m.lastError <> invalid then
            status = status + "Not connected"
        else
            status = status + "Connecting…"
        end if
        if m.state <> invalid then
            if m.lastError <> invalid then status = status + " · " + m.lastError
            if tz = "" then
                status = status + " · Times in this Roku's time zone"
            else if not PT_KnownZone(tz) then
                status = status + " · Times in this Roku's time zone (" + tz + " not built in)"
            end if
        end if
    end if
    m.status.text = status
end sub

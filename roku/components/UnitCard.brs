sub init()
    PT_SetFontSizes({ name: 40, day: 30, time: 96, given: 28, count: 30 })
    m.bg = m.top.findNode("bg")
    m.edge = m.top.findNode("edge")
    m.name = m.top.findNode("name")
    m.day = m.top.findNode("day")
    m.time = m.top.findNode("time")
    m.barBg = m.top.findNode("barBg")
    m.barFill = m.top.findNode("barFill")
    m.given = m.top.findNode("given")
    m.count = m.top.findNode("count")
end sub

sub draw()
    c = m.top.model
    if type(c) <> "roAssociativeArray" or c.level = invalid then return
    w = m.top.width
    green = "0x6FC2A8FF"
    amber = "0xF0B75AFF"
    red = "0xFF8A80FF"
    gray = "0x9AA5A0FF"
    text = "0xE8ECE9FF"

    accent = green
    if c.level = "soon" then accent = amber
    if c.level = "due" then accent = red
    if c.level = "unknown" then accent = gray

    ' Name (up to 2 lines), status line, due time large, bar, then
    ' "Given ... · who" and the countdown.
    inner = w - 54 - 40
    m.name.width = inner
    m.name.text = c.name
    nameH = m.name.boundingRect().height
    if nameH < 48 then nameH = 48
    y = 30 + nameH + 12
    m.day.translation = [54, y]
    m.day.width = inner
    m.day.text = c.dayText
    y = y + 44
    m.time.translation = [54, y]
    m.time.width = inner
    m.time.horizAlign = "left"
    m.time.text = c.timeText
    y = y + 118

    m.barBg.translation = [54, y]
    m.barBg.width = inner
    m.barFill.translation = [54, y]
    m.barFill.width = inner * c.pct / 100
    m.barFill.visible = c.pct > 0

    y = y + 18 + 22
    m.given.translation = [54, y]
    m.given.width = inner * 0.6
    m.given.text = c.givenText
    m.count.translation = [54 + inner * 0.6, y - 2]
    m.count.width = inner * 0.4
    m.count.text = c.countText

    h = y + 40 + 30
    m.bg.width = w
    m.bg.height = h
    m.edge.height = h
    m.top.cardHeight = h

    m.edge.color = accent
    m.barFill.color = accent
    m.bg.color = "0x1E2321FF"
    m.name.color = text
    m.day.color = gray
    m.time.color = text
    m.count.color = text
    if c.level = "soon" then m.time.color = amber
    if c.level = "due" then
        ' Due or overdue: name, time and status in red.
        m.bg.color = "0x3D1A17FF"
        m.name.color = red
        m.day.color = red
        m.time.color = red
        m.count.color = red
    end if
end sub

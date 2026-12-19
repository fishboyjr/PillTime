sub init()
    m.top.backgroundColor = "0x000000FF"
    m.top.backgroundURI = ""
    m.bg = m.top.findNode("bg")
    m.drift = m.top.findNode("drift")
    m.dash = m.top.findNode("dash")
    m.dash.observeField("dueNow", "onDue")
    m.step = 0
    t = m.top.findNode("driftTimer")
    t.observeField("fire", "onDrift")
    t.control = "start"
end sub

sub onConfig()
    m.dash.config = m.top.config
    m.dash.running = true
end sub

sub onDue()
    if m.dash.dueNow then
        m.bg.color = "0x5A1410FF"
    else
        m.bg.color = "0x000000FF"
    end if
end sub

' Moves everything by up to 24 px, one step a minute.
sub onDrift()
    offsets = [[0, 0], [24, 12], [12, 24], [-12, 12], [-24, -12], [0, -24], [24, -12], [-12, -24]]
    m.step = (m.step + 1) mod offsets.Count()
    m.drift.translation = offsets[m.step]
end sub

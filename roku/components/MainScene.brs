sub init()
    m.top.backgroundColor = "0x141816FF"
    m.top.backgroundURI = ""
    m.dash = m.top.findNode("dash")
    m.setup = m.top.findNode("setup")
    m.setup.observeField("done", "onSetupDone")
    m.config = invalid
end sub

function ready(c as dynamic) as boolean
    if type(c) <> "roAssociativeArray" then return false
    if c.demo = true then return true
    return c.token <> invalid and c.token <> "" and c.owner <> "" and c.repo <> ""
end function

sub onConfig()
    c = m.top.config
    m.setup.config = c
    if ready(c) then
        m.config = c
        m.dash.config = c
        showDashboard()
    else
        showSetup()
    end if
end sub

sub showDashboard()
    m.setup.active = false
    m.setup.visible = false
    m.dash.visible = true
    m.dash.running = true
    m.dash.setFocus(true)
end sub

sub showSetup()
    m.setup.canCancel = ready(m.config)
    if ready(m.config) and m.config.demo <> true then m.setup.config = m.config
    m.dash.visible = false
    m.dash.running = false
    m.setup.visible = true
    m.setup.active = true
end sub

sub onSetupDone()
    d = m.setup.done
    if d.action = "cancel" then
        showDashboard()
        return
    end if
    if d.action = "demo" then
        ' Keep the owner/repo/token typed so far; only switch to sample data.
        m.config = { demo: true }
        if type(m.top.config) = "roAssociativeArray" then
            saved = {}
            saved.Append(m.top.config)
            saved.demo = true
            m.top.savedConfig = saved
        else
            m.top.savedConfig = m.config
        end if
    else
        m.config = d.config
        m.top.savedConfig = d.config
    end if
    m.dash.config = invalid
    m.dash.config = m.config
    showDashboard()
end sub

function onKeyEvent(key as string, press as boolean) as boolean
    if not press then return false
    if m.dash.visible and (key = "options" or key = "OK") then
        showSetup()
        return true
    end if
    if m.setup.visible and key = "back" and ready(m.config) then
        showDashboard()
        return true
    end if
    return false
end function

' PillTime for Roku: entry points.
'
' Main() runs the dashboard channel. RunScreenSaver() runs the same cards as
' a screensaver. Both keep the setup (owner, repo, read-only token) in the
' channel's registry section, which only this channel can read.

sub Main(args as dynamic)
    RunScene("MainScene", args)
end sub

sub RunScreenSaver()
    RunScene("SaverScene", {})
end sub

sub RunScene(sceneName as string, args as dynamic)
    screen = CreateObject("roSGScreen")
    port = CreateObject("roMessagePort")
    screen.SetMessagePort(port)
    scene = screen.CreateScene(sceneName)
    screen.Show()
    scene.observeField("savedConfig", port)
    if type(args) = "roAssociativeArray" then scene.launchArgs = args
    scene.config = LoadConfig()
    while true
        msg = Wait(0, port)
        t = type(msg)
        if t = "roSGScreenEvent" then
            if msg.IsScreenClosed() then return
        else if t = "roSGNodeEvent" then
            if msg.GetField() = "savedConfig" then SaveConfig(msg.GetData())
        end if
    end while
end sub

' ---------- registry ----------

function Registry() as object
    return CreateObject("roRegistrySection", "PillTime")
end function

' { owner, repo, path, token, demo }. Empty token = not set up yet.
function LoadConfig() as object
    built = PT_BuildConfig()
    if built.demo = true then return { owner: built.owner, repo: built.repo, path: built.path, token: "", demo: true }
    if built.token <> "" then return built
    r = Registry()
    c = { owner: built.owner, repo: built.repo, path: built.path, token: "", demo: false }
    for each k in ["owner", "repo", "path", "token"]
        if r.Exists(k) then c[k] = r.Read(k)
    end for
    c.demo = r.Exists("demo") and r.Read("demo") = "1"
    return c
end function

sub SaveConfig(c as dynamic)
    if type(c) <> "roAssociativeArray" then return
    r = Registry()
    for each k in ["owner", "repo", "path", "token"]
        if c[k] <> invalid then r.Write(k, c[k]) else r.Write(k, "")
    end for
    if c.demo = true then r.Write("demo", "1") else r.Write("demo", "0")
    r.Flush()
end sub

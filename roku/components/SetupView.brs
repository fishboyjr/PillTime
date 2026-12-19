sub init()
    PT_SetFontSizes({ title: 44, hint: 26, list: 32, error: 28 })
    m.list = m.top.findNode("list")
    m.error = m.top.findNode("error")
    m.list.observeField("itemSelected", "onSelected")
    m.values = { owner: "fishboyjr", repo: "PillTime-data", path: "state.json", token: "" }
    m.task = invalid
    m.dialog = invalid
    buildList()
end sub

sub onConfig()
    c = m.top.config
    if type(c) = "roAssociativeArray" then
        for each k in ["owner", "repo", "path", "token"]
            if c[k] <> invalid and c[k] <> "" then m.values[k] = c[k]
        end for
    end if
    m.error.text = ""
    buildList()
end sub

sub onActive()
    if m.top.active then
        m.error.text = ""
        m.list.setFocus(true)
    end if
end sub

function masked(token as string) as string
    if token = "" then return "(not set)"
    if Len(token) <= 15 then return Left(token, 4) + "…"
    return Left(token, 11) + "…" + Right(token, 4)
end function

sub buildList()
    if m.list = invalid then return
    m.actions = ["owner", "repo", "token", "save", "demo"]
    labels = ["Owner: " + m.values.owner, "Repository: " + m.values.repo, "Token: " + masked(m.values.token), "Save and connect", "Try with sample data"]
    if m.top.canCancel then
        m.actions.Push("cancel")
        labels.Push("Cancel")
    end if
    content = CreateObject("roSGNode", "ContentNode")
    for each l in labels
        item = content.createChild("ContentNode")
        item.title = l
    end for
    focus = m.list.itemFocused
    m.list.content = content
    if focus > 0 and focus < labels.Count() then m.list.jumpToItem = focus
end sub

sub onSelected()
    action = m.actions[m.list.itemSelected]
    if action = "owner" then
        openKeyboard("owner", "GitHub owner", "The account that owns the data repo.")
    else if action = "repo" then
        openKeyboard("repo", "Data repository", "The private repo that holds state.json.")
    else if action = "token" then
        openKeyboard("token", "Read-only token", "Fine-grained token, Contents: Read-only, this repo only. It starts with github_pat_.")
    else if action = "save" then
        save()
    else if action = "demo" then
        m.top.done = { action: "demo", config: { demo: true } }
    else if action = "cancel" then
        m.top.done = { action: "cancel" }
    end if
end sub

sub openKeyboard(key as string, title as string, message as string)
    d = CreateObject("roSGNode", "StandardKeyboardDialog")
    d.title = title
    d.message = [message]
    d.text = m.values[key]
    d.buttons = ["OK", "Cancel"]
    d.observeField("buttonSelected", "onKeyboardButton")
    d.observeField("wasClosed", "onKeyboardClosed")
    m.dialogKey = key
    m.dialog = d
    m.top.getScene().dialog = d
end sub

sub onKeyboardButton()
    d = m.dialog
    if d = invalid then return
    if d.buttonSelected = 0 then
        m.values[m.dialogKey] = d.text.Trim()
        buildList()
    end if
    d.close = true
end sub

sub onKeyboardClosed()
    m.dialog = invalid
    m.list.setFocus(true)
end sub

sub save()
    v = m.values
    if v.owner = "" or v.repo = "" or v.token = "" then
        m.error.text = "Fill in all three."
        return
    end if
    if m.task <> invalid then return
    m.error.text = "Connecting…"
    m.pending = { owner: v.owner, repo: v.repo, path: v.path, token: v.token, demo: false }
    m.task = CreateObject("roSGNode", "FetchTask")
    m.task.config = m.pending
    m.task.observeField("result", "onTestResult")
    m.task.control = "run"
end sub

sub onTestResult()
    r = m.task.result
    m.task.unobserveField("result")
    m.task = invalid
    if r.ok = true then
        m.error.text = ""
        m.top.done = { action: "save", config: m.pending }
    else
        m.error.text = r.error
    end if
end sub

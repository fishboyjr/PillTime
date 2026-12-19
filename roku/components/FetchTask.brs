sub init()
    m.top.functionName = "fetchState"
end sub

sub fetchState()
    c = m.top.config
    if type(c) <> "roAssociativeArray" then
        m.top.result = { ok: false, error: "No setup." }
        return
    end if
    path = "state.json"
    if c.path <> invalid and c.path <> "" then path = c.path
    xfer = CreateObject("roUrlTransfer")
    port = CreateObject("roMessagePort")
    xfer.SetMessagePort(port)
    xfer.SetUrl(PT_ContentsUrl(c.owner, c.repo, path))
    xfer.SetCertificatesFile("common:/certs/ca-bundle.crt")
    xfer.InitClientCertificates()
    xfer.AddHeader("Authorization", "Bearer " + c.token)
    xfer.AddHeader("Accept", "application/vnd.github+json")
    xfer.AddHeader("User-Agent", "PillTime-Roku")
    xfer.AddHeader("X-GitHub-Api-Version", "2022-11-28")
    xfer.RetainBodyOnError(true)
    if not xfer.AsyncGetToString() then
        m.top.result = { ok: false, error: "Could not start the request." }
        return
    end if
    msg = Wait(20000, port)
    if type(msg) <> "roUrlEvent" then
        xfer.AsyncCancel()
        m.top.result = { ok: false, error: "GitHub did not answer within 20 seconds." }
        return
    end if
    code = msg.GetResponseCode()
    if code <> 200 then
        m.top.result = { ok: false, error: PT_ExplainStatus(code, msg.GetFailureReason()) }
        return
    end if
    r = PT_DecodeContents(msg.GetString())
    if r.error <> invalid then
        m.top.result = { ok: false, error: r.error }
    else
        m.top.result = { ok: true, state: r.state }
    end if
end sub

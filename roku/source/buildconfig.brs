' Defaults for the setup screen. roku/build.mjs rewrites this file inside
' the zip only (never in the repo): PILLTIME_ROKU_TOKEN builds a token in,
' --demo builds a sample-data-only channel.
function PT_BuildConfig() as object
    return { owner: "fishboyjr", repo: "PillTime-data", path: "state.json", token: "", demo: false }
end function

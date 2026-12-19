' Font sizes are set here rather than with <Font uri="font:SystemFontFile">
' children: a node's font starts as a system font (set in the XML), then the
' size is changed. sizes: { nodeId: size }. Quote camelCase ids: literal keys may come back
' lowercased when iterated.
sub PT_SetFontSizes(sizes as object)
    for each id in sizes
        n = m.top.findNode(id)
        if n <> invalid then
            n.font.size = sizes[id]
            if n.hasField("focusedFont") then n.focusedFont.size = sizes[id]
        end if
    end for
end sub

#!/bin/sh
# Rebuild index.html from src/
cd "$(dirname "$0")"
{ cat src/head.html src/body.html; echo '<script>'; sed '/^if (typeof module/d' src/solver.js; echo '</script><script>'; cat src/ui.js; echo '</script></body></html>'; } > index.html

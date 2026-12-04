#!/bin/zsh
# quick guard: every engine module must parse (catches a // comment that swallowed the rest of a line)
cd "$(dirname "$0")/.."; bad=0
for f in $(find engine -name "*.js"); do out=$(node --check --input-type=module < "$f" 2>&1) || { echo "$f: $(echo "$out" | grep -m1 SyntaxError)"; bad=1; }; done
[ $bad = 0 ] && echo "syntax ok"; exit $bad

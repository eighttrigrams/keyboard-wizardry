# Structured LISP editing:

- ctrl+cmd+j move sexp leftwards
- ctrl+cmd+l move sexp rightwards
- option+k - into next SEXP (down list)
- option+i - out of SEXP, forward (forward up list)
- option+j - paredit backward
- option+l - paredit forward
- control+option+i - backward up list
- control+option+k - backward down list
- option+delete - kill form leftward (backward-kill-sexp)
- option+´ - kill form rightward (kill-sexp)
- control+j - go to beginning of the SEXP
    - if already at the beginning of the SEXP, stay there (don't jump out of it)
- control+l - go to the end of the SEXP
    - if already at the end of the SEXP, stay there (don't jump out of it)
- control+delete - kill from where we are inside a SEXP to the beginning of the SEXP

- any of the movements + shift highlights or extends an existing highlight to from where we are to where we jump

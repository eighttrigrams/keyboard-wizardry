# The different editor modes of the ijkl-editor

Currently the following modes are supported

1. Markdown - most widely used, on markdown files and on all text fields in plurama knowledge management apps
    - has inline support for other languages inside fenced blocks
        - Clojure
        - Shell-like (behaviour see below) 
        - JSON (behaves as in a JSON file, see below)
        - currently no support for any other languages embedded in markdown
    - ctrl + j and ctrl + l jump to beginnings and ends of blocks 
2. Input fields 
    - ctrl + j and ctrl + l jump to beginnings and ends of input field
3. Text - for text files
    - *.txt
    - ctrl + j and ctrl + l jump to beginnings and ends of lines
        - if its at the beginning of a line, next ctrl + j brings cursor to end of previous line, if its at end of line, ctrl + l brings cursor to beginning of next line
    - similar to markdown, but
    - doesnt support block wise navigation
    - doesn't support fenced special syntax handling
4. Shell-likes
    - *.sh, *.conf, *.conf.template, .*rc (.envrc, .zshrc, .bashrc), 
    - .gitignore, .dockerignore
    - for sh files etc.
    - currently behaves exactly like text editing
5. Clojure - for Clojure source files
    - *.clj, *.cljs, *.cljc, *.edn
    - option + j/l/i/k move by form, over the whole file
        - the same four motions markdown has inside a fenced clojure block,
          with the file for bounds instead of the block
    - ctrl + j and ctrl + l jump to beginnings and ends of blocks, as in markdown
        - a Clojure file has a blank line between top-level forms, so a block
          is a top-level form
    - no structural editing (slurp, barf, drag, kill), only motion
6. JSON - for JSON files
    - *.json, *.jsonc
    - separate from Clojure, but the same keys: Clojure's bindings on JSON
    - a value is a form, an object or an array is a list, and the colon is
      whitespace beside the comma — so a key and its value are two forms, as
      in a Clojure map
        - "abc":"def"| and option + delete gives "abc":|
    - comments are JSONC's, // and /* */

Implementation note: Try to make it such that shared behaviour is 
modeled by inheritance. I.e. every editor supports the cmd+ijkl
keybindings in the same way, so we shouldn't need to define this 
for every editor type.

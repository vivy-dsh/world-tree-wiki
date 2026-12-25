// Command passages connects World Tree to the embedded WeKnora text kernel.
// Input and output are single JSON objects over stdin/stdout. No network or credentials.
package main

import (
	"encoding/json"
	"os"
	"regexp"
	"worldtree/chunker"
	"worldtree/searchutil"
)

type request struct {
	Body  string
	Query string
	Check bool
}
type passage struct {
	Text    string `json:"text"`
	Header  string `json:"header"`
	Start   int    `json:"start"`
	End     int    `json:"end"`
	Snippet string `json:"snippet,omitempty"`
}

func main() {
	var input request
	if err := json.NewDecoder(os.Stdin).Decode(&input); err != nil {
		panic(err)
	}
	if input.Check {
		// An imported draft is itself a source, not an expanded model rewrite.
		err := validateWikiRewrite(input.Body, map[string]string{"NewContent": input.Body})
		if e := json.NewEncoder(os.Stdout).Encode(map[string]bool{"repeated": err != nil}); e != nil {
			panic(e)
		}
		return
	}
	cfg := chunker.DefaultConfig()
	cfg.Strategy = chunker.StrategyAuto
	chunks, diag := chunker.SplitWithDiagnostics(input.Body, cfg)
	items := make([]passage, 0, len(chunks))
	for _, c := range chunks {
		items = append(items, passage{c.Content, c.ContextHeader, c.Start, c.End, searchutil.ExtractSnippet(c.Content, regexp.QuoteMeta(input.Query))})
	}
	if err := json.NewEncoder(os.Stdout).Encode(map[string]any{"strategy": diag.SelectedTier, "passages": items}); err != nil {
		panic(err)
	}
}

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

type identity struct {
	ID    string
	Names []string
}

func (i identity) surface() dedupSurface {
	return dedupSurface{slugTokens: slugBaseTokens(i.ID), nameGramSets: gramsPerSurface(i.Names)}
}

type request struct {
	Source     string
	Target     identity
	Candidates []identity
	Body       string
	Query      string
	Check      bool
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
		if input.Source == "" {
			input.Source = input.Body
		}
		err := validateWikiRewrite(input.Body, map[string]string{"NewContent": input.Source})
		if e := json.NewEncoder(os.Stdout).Encode(map[string]bool{"repeated": err != nil}); e != nil {
			panic(e)
		}
		return
	}
	matches := map[string]float64{}
	target := input.Target.surface()
	for _, p := range input.Candidates {
		if score := dedupPairScore(target, p.surface()); score >= 0.6 {
			matches[p.ID] = score
		}
	}
	cfg := chunker.DefaultConfig()
	cfg.Strategy = chunker.StrategyAuto
	chunks, diag := chunker.SplitWithDiagnostics(input.Body, cfg)
	items := make([]passage, 0, len(chunks))
	for _, c := range chunks {
		items = append(items, passage{c.Content, c.ContextHeader, c.Start, c.End, searchutil.ExtractSnippet(c.Content, regexp.QuoteMeta(input.Query))})
	}
	if err := json.NewEncoder(os.Stdout).Encode(map[string]any{"matches": matches, "strategy": diag.SelectedTier, "passages": items}); err != nil {
		panic(err)
	}
}

package webui

import (
	"io/fs"
	"regexp"
	"strings"
	"testing"
	"unicode"
)

func mustReadAsset(t *testing.T, name string) string {
	t.Helper()
	raw, err := fs.ReadFile(Assets, name)
	if err != nil {
		t.Fatalf("read embedded asset %s: %v", name, err)
	}
	if len(strings.TrimSpace(string(raw))) == 0 {
		t.Fatalf("embedded asset %s is empty", name)
	}
	return string(raw)
}

func extractDictionarySection(t *testing.T, src, startMarker, endMarker string) map[string]bool {
	t.Helper()
	start := strings.Index(src, startMarker)
	if start < 0 {
		t.Fatalf("missing dictionary start marker %q", startMarker)
	}
	rest := src[start+len(startMarker):]
	end := strings.Index(rest, endMarker)
	if end < 0 {
		t.Fatalf("missing dictionary end marker %q after %q", endMarker, startMarker)
	}
	section := rest[:end]
	keyRe := regexp.MustCompile(`(?m)^\s*"([^"]+)":`)
	keys := make(map[string]bool)
	for _, match := range keyRe.FindAllStringSubmatch(section, -1) {
		keys[match[1]] = true
	}
	if len(keys) == 0 {
		t.Fatalf("parsed zero keys for section %q", startMarker)
	}
	return keys
}

func hasCJKOrFlag(text string) (hasCJK bool, hasFlag bool) {
	for _, r := range text {
		if unicode.In(r, unicode.Han) {
			hasCJK = true
		}
		if r >= 0x1F1E6 && r <= 0x1F1FF {
			hasFlag = true
		}
	}
	return hasCJK, hasFlag
}

func TestEmbeddedAssetsExistAndComplyWithCSP(t *testing.T) {
	required := []string{
		"index.html",
		"css/tokens.css",
		"css/base.css",
		"css/components.css",
		"css/pages.css",
		"fonts/geist.woff2",
		"js/api.js",
		"js/data.js",
		"js/i18n.js",
		"js/logstream.js",
		"js/main.js",
		"js/oauth.js",
		"js/store.js",
		"js/theme-init.js",
		"js/theme.js",
		"js/ui.js",
	}
	for _, name := range required {
		mustReadAsset(t, name)
	}

	html := mustReadAsset(t, "index.html")
	if !strings.Contains(html, `id="c-stream-idle-timeout"`) {
		t.Fatalf("index.html is missing #c-stream-idle-timeout input")
	}
	if !strings.Contains(html, `https://github.com/Thanhh2615/opencode2api`) {
		t.Fatalf("index.html version link should point to Thanhh2615/opencode2api")
	}

	cspViolations := []struct {
		name string
		re   *regexp.Regexp
	}{
		{"inline style tag", regexp.MustCompile(`(?i)<style[\s>]`)},
		{"inline style attribute", regexp.MustCompile(`(?i)\sstyle\s*=`)},
		{"inline onclick attribute", regexp.MustCompile(`(?i)\sonclick\s*=`)},
		{"external stylesheet/script link", regexp.MustCompile(`(?i)<(?:link|script)[^>]+(?:href|src)=["']https?:`)},
	}
	for _, check := range cspViolations {
		if check.re.MatchString(html) {
			t.Fatalf("index.html violates CSP policy (%s)", check.name)
		}
	}
}

func TestWebUIBilingualParityAndNoCJKLeftovers(t *testing.T) {
	html := mustReadAsset(t, "index.html")
	i18nSrc := mustReadAsset(t, "js/i18n.js")

	if hasCJK, hasFlag := hasCJKOrFlag(html); hasCJK || hasFlag {
		t.Fatalf("index.html contains unexpected characters (hasCJK=%v, hasFlag=%v)", hasCJK, hasFlag)
	}
	if hasCJK, hasFlag := hasCJKOrFlag(i18nSrc); hasCJK || hasFlag {
		t.Fatalf("js/i18n.js contains unexpected characters (hasCJK=%v, hasFlag=%v)", hasCJK, hasFlag)
	}

	enKeys := extractDictionarySection(t, i18nSrc, "\n  en: {", "\n  vi: {")
	viKeys := extractDictionarySection(t, i18nSrc, "\n  vi: {", "\n};")

	for key := range enKeys {
		if !viKeys[key] {
			t.Errorf("i18n key %q exists in en but is missing in vi", key)
		}
	}
	for key := range viKeys {
		if !enKeys[key] {
			t.Errorf("i18n key %q exists in vi but is missing in en", key)
		}
	}

	usedKeys := make(map[string]bool)
	attrRe := regexp.MustCompile(`data-i18n="([^"]+)"`)
	for _, m := range attrRe.FindAllStringSubmatch(html, -1) {
		usedKeys[m[1]] = true
	}
	multiAttrRe := regexp.MustCompile(`data-i18n-attr="([^"]+)"`)
	for _, m := range multiAttrRe.FindAllStringSubmatch(html, -1) {
		for _, pair := range strings.Split(m[1], ",") {
			parts := strings.SplitN(strings.TrimSpace(pair), ":", 2)
			if len(parts) == 2 && parts[1] != "" {
				usedKeys[strings.TrimSpace(parts[1])] = true
			}
		}
	}

	jsCallRe := regexp.MustCompile(`(?s)\bt\(\s*(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|` + "`[^`]*`" + `)\s*,\s*"([^"]+)"`)
	err := fs.WalkDir(Assets, "js", func(path string, d fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if d.IsDir() || !strings.HasSuffix(path, ".js") || path == "js/i18n.js" {
			return nil
		}
		src := mustReadAsset(t, path)
		for _, m := range jsCallRe.FindAllStringSubmatch(src, -1) {
			usedKeys[m[1]] = true
		}
		return nil
	})
	if err != nil {
		t.Fatalf("walk js assets: %v", err)
	}

	for key := range usedKeys {
		if !enKeys[key] {
			t.Errorf("referenced i18n key %q is missing in en dictionary", key)
		}
		if !viKeys[key] {
			t.Errorf("referenced i18n key %q is missing in vi dictionary", key)
		}
	}
}

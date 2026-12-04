package config

import (
	"os"
	"path/filepath"
	"testing"
)

func TestLoadStreamIdleTimeoutSeconds(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "config.json")
	content := `{
		"listen": "127.0.0.1:8080",
		"server_keys": ["sk-test-local-key"],
		"anonymous": true,
		"performance": {
			"stream_idle_timeout_seconds": 90
		},
		"webui": {
			"enabled": false
		}
	}`
	if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
	cfg, err := Load(path)
	if err != nil {
		t.Fatalf("Load failed: %v", err)
	}
	if cfg.Performance.StreamIdleTimeoutSeconds != 90 {
		t.Fatalf("StreamIdleTimeoutSeconds = %d, want 90", cfg.Performance.StreamIdleTimeoutSeconds)
	}

	badPath := filepath.Join(dir, "bad.json")
	badContent := `{
		"listen": "127.0.0.1:8080",
		"server_keys": ["sk-test-local-key"],
		"anonymous": true,
		"performance": {
			"stream_idle_timeout_seconds": -1
		},
		"webui": {
			"enabled": false
		}
	}`
	if err := os.WriteFile(badPath, []byte(badContent), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := Load(badPath); err == nil {
		t.Fatal("expected error for negative stream_idle_timeout_seconds, got nil")
	}
}

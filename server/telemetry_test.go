package main

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestNewTelemetryClient(t *testing.T) {
	t.Run("disabled without credentials", func(t *testing.T) {
		for _, tc := range []struct{ key, url string }{{"", ""}, {"key", ""}, {"", "https://example.com"}} {
			client, err := newTelemetryClient(tc.key, tc.url)
			require.NoError(t, err)
			assert.Nil(t, client)
		}
	})

	t.Run("enabled with credentials", func(t *testing.T) {
		client, err := newTelemetryClient("key", "https://example.com")
		require.NoError(t, err)
		require.NotNil(t, client)
		assert.NoError(t, client.Close())
	})
}

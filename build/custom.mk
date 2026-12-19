# Include custom targets and environment variables here

# Telemetry (RudderStack) is disabled unless both values are given at build time, e.g.
#   make dist RUDDER_WRITE_KEY=<your key> RUDDER_DATA_PLANE_URL=https://<your data plane>
# The upstream project's key is intentionally not used, so no usage data is sent to Mattermost, Inc.
RUDDER_WRITE_KEY ?=
RUDDER_DATA_PLANE_URL ?=

GO_BUILD_FLAGS += -ldflags '-X "main.rudderWriteKey=$(RUDDER_WRITE_KEY)" -X "main.rudderDataPlaneURL=$(RUDDER_DATA_PLANE_URL)"'

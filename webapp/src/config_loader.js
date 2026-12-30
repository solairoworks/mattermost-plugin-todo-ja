// Added in this fork: loads the plugin settings (ranks and so on) from the server, and tries again
// when that fails. Without it one failed request at startup hides the rank field until a reload.

// The wait before each new attempt. After the last one, the next attempt is made when the user
// opens the task list or the form, or when the connection comes back.
export const CONFIG_RETRY_DELAYS = [2000, 5000, 15000, 30000, 60000];

// readConfig returns the settings of a /config response, and throws when it does not hold any.
export const readConfig = async (resp) => {
    if (!resp.ok) {
        throw new Error(`Failed to fetch the configuration: ${resp.status}`);
    }
    const data = await resp.json();
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('Failed to fetch the configuration: unexpected response');
    }
    return data;
};

// request resolves to the settings or rejects, and apply stores them. The settings in use are left
// alone when a request fails.
export const createConfigLoader = (request, apply, delays = CONFIG_RETRY_DELAYS) => {
    // Whether settings were received. No ranks at all is a valid setting, so this is kept apart.
    let loaded = false;
    let requesting = false;
    let timer = null;

    // Identifies the latest request, so that the answer of an older one is ignored.
    let current = 0;

    const cancel = () => {
        current++;
        requesting = false;
        clearTimeout(timer);
        timer = null;
    };

    const attempt = async (retries) => {
        cancel();
        const id = current;
        requesting = true;

        let data;
        try {
            data = await request();
        } catch (error) {
            if (id === current) {
                requesting = false;
                if (retries < delays.length) {
                    timer = setTimeout(() => attempt(retries + 1), delays[retries]);
                }
            }
            return;
        }

        if (id === current) {
            requesting = false;
            loaded = true;
            apply(data);
        }
    };

    return {

        // Requests the settings, also when there are some already.
        load: () => attempt(0),

        // Requests the settings only when none were received yet.
        ensure: () => (loaded || requesting ? Promise.resolve() : attempt(0)),

        // Stores settings the server sent on its own. They are newer than any pending request.
        receive: (data) => {
            cancel();
            loaded = true;
            apply(data);
        },

        // Gives up the pending request and attempt.
        stop: cancel,
    };
};

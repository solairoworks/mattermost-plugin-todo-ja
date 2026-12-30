import {createConfigLoader, readConfig} from './config_loader';

const flush = async () => {
    for (let i = 0; i < 5; i++) {
        await Promise.resolve(); // eslint-disable-line no-await-in-loop
    }
};

const advance = async (ms) => {
    jest.advanceTimersByTime(ms);
    await flush();
};

// deferred returns a promise together with the functions that settle it.
const deferred = () => {
    const result = {};
    result.promise = new Promise((resolve, reject) => Object.assign(result, {resolve, reject}));
    return result;
};

// requestOf returns a request that waits for the promise.
const requestOf = (promise) => jest.fn(() => promise);

describe('createConfigLoader', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    test('tries again after a failure, and stops once it succeeds', async () => {
        const data = {ranks: [{rank: 'S'}]};
        const request = jest.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue(data);
        const apply = jest.fn();
        await createConfigLoader(request, apply, [100, 200]).load();
        expect(apply).not.toHaveBeenCalled();

        await advance(99);
        expect(request).toHaveBeenCalledTimes(1);
        await advance(1);
        expect(apply.mock.calls).toEqual([[data]]);
        await advance(10000);
        expect(request).toHaveBeenCalledTimes(2);
    });

    test('limits the attempts, and starts over when the screen is opened', async () => {
        const request = jest.fn().mockRejectedValue(new Error('down'));
        const loader = createConfigLoader(request, jest.fn(), [100, 200]);
        await loader.load();
        await advance(100);
        await advance(199);
        expect(request).toHaveBeenCalledTimes(2);
        await advance(1);
        expect(request).toHaveBeenCalledTimes(3);
        await advance(10000);
        expect(request).toHaveBeenCalledTimes(3);

        await loader.ensure();
        expect(request).toHaveBeenCalledTimes(4);
        await advance(100);
        expect(request).toHaveBeenCalledTimes(5);
    });

    test('ensure does not request again once loaded, even without any rank', async () => {
        const request = jest.fn().mockResolvedValue({ranks: []});
        const loader = createConfigLoader(request, jest.fn());
        await loader.load();
        await loader.ensure();
        expect(request).toHaveBeenCalledTimes(1);
        await loader.load();
        expect(request).toHaveBeenCalledTimes(2);
    });

    test('ensure does not add a request to the one under way', async () => {
        const pending = deferred();
        const request = requestOf(pending.promise);
        const loader = createConfigLoader(request, jest.fn());
        const loading = loader.load();
        await loader.ensure();
        expect(request).toHaveBeenCalledTimes(1);
        pending.resolve({});
        await loading;
    });

    test('ensure replaces a waiting attempt instead of adding one', async () => {
        const request = jest.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue({});
        const loader = createConfigLoader(request, jest.fn(), [100]);
        await loader.load();
        await loader.ensure();
        await advance(10000);
        expect(request).toHaveBeenCalledTimes(2);
    });

    test('settings sent by the server win over an older request', async () => {
        const pending = deferred();
        const apply = jest.fn();
        const loader = createConfigLoader(requestOf(pending.promise), apply);
        const loading = loader.load();
        loader.receive({ranks: ['new']});
        pending.resolve({ranks: ['old']});
        await loading;
        expect(apply.mock.calls).toEqual([[{ranks: ['new']}]]);
    });

    test('settings sent by the server end the attempts', async () => {
        const request = jest.fn().mockRejectedValue(new Error('down'));
        const loader = createConfigLoader(request, jest.fn(), [100]);
        await loader.load();
        loader.receive({});
        await advance(10000);
        await loader.ensure();
        expect(request).toHaveBeenCalledTimes(1);
    });

    test('stop ends the attempts', async () => {
        const request = jest.fn().mockRejectedValue(new Error('down'));
        const loader = createConfigLoader(request, jest.fn(), [100]);
        await loader.load();
        loader.stop();
        await advance(10000);
        expect(request).toHaveBeenCalledTimes(1);
    });
});

describe('readConfig', () => {
    test('returns the settings', async () => {
        await expect(readConfig({ok: true, json: async () => ({ranks: []})})).resolves.toEqual({ranks: []});
    });

    test('rejects an error response, even when it is JSON', async () => {
        await expect(readConfig({ok: false, status: 503, json: async () => ({error: 'x'})})).rejects.toThrow('503');
    });

    test('rejects a response without settings', async () => {
        await expect(readConfig({ok: true, json: async () => null})).rejects.toThrow('unexpected response');
    });
});

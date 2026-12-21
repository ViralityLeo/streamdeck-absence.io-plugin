const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

function loadScript(filename, globals) {
    const html = readFileSync(join(__dirname, '../com.cajigas.absence.sdPlugin', filename), 'utf8');
    const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
    const messages = [];
    const logs = [];
    class WebSocket {
        static OPEN = 1;
        readyState = WebSocket.OPEN;
        send(message) {
            messages.push(JSON.parse(message));
        }
    }
    const log = (...args) => logs.push(args);
    const context = vm.createContext({ ...globals, WebSocket, console: { log, error: log } });
    vm.runInContext(script, context);
    return { context, messages, logs };
}

test('legacy action credentials are cleared only after secure storage is read back', async () => {
    const { context, messages } = loadScript('index.html');
    context.connectElgatoStreamDeckSocket(1234, 'plugin', 'registerPlugin', '{}');
    const socket = vm.runInContext('websocket', context);
    const receive = (event, settings) => socket.onmessage({
        data: JSON.stringify({ event, context: 'action', payload: { settings } })
    });
    const credentials = { userId: 'user', apiKey: 'dummy-key' };
    await receive('willAppear', { ...credentials, workType: 'work' });
    assert.deepEqual(messages, []);
    await receive('didReceiveGlobalSettings', {});
    assert.deepEqual(messages.splice(0), [
        { event: 'setGlobalSettings', context: 'plugin', payload: credentials },
        { event: 'getGlobalSettings', context: 'plugin' }
    ]);
    await receive('didReceiveGlobalSettings', credentials);
    assert.deepEqual(messages, [
        { event: 'setSettings', context: 'action', payload: { workType: 'work' } }
    ]);
});

test('the inspector writes credentials only to global settings and never logs the test key', async () => {
    const elements = {
        userId: { value: 'user' },
        apiKey: { value: 'dummy-key' },
        timezone: { value: 'Europe/Madrid' },
        workType: { value: 'work' },
        testBtn: {},
        statusMessage: { style: {} }
    };
    const { context, messages, logs } = loadScript('propertyInspector.html', {
        document: { getElementById: id => elements[id], addEventListener() {} },
        alert() {},
        setTimeout() {}
    });
    context.connectElgatoStreamDeckSocket(1234, 'inspector', 'registerPropertyInspector', '{}', '{"context":"action"}');
    context.saveSettings();
    await context.testCredentials();
    assert.deepEqual(messages.find(message => message.event === 'setSettings').payload, {
        timezone: 'Europe/Madrid', workType: 'work'
    });
    assert.equal(messages.find(message => message.event === 'setGlobalSettings').payload.apiKey, 'dummy-key');
    assert.equal(messages.find(message => message.event === 'sendToPlugin').payload.apiKey, 'dummy-key');
    assert.doesNotMatch(JSON.stringify(logs), /dummy-key/);
});

test('the plugin replies to the inspector without returning credentials', async () => {
    const { context, messages, logs } = loadScript('index.html');
    context.connectElgatoStreamDeckSocket(1234, 'plugin', 'registerPlugin', '{}');
    vm.runInContext('AbsenceAPI.prototype.getTodayTimespans = async () => ({ success: true })', context);
    const socket = vm.runInContext('websocket', context);
    await socket.onmessage({
        data: JSON.stringify({
            event: 'sendToPlugin',
            action: 'com.cajigas.absence.clockin',
            context: 'action',
            payload: { action: 'testCredentials', userId: 'user', apiKey: 'dummy-key' }
        })
    });
    assert.equal(messages[0].event, 'sendToPropertyInspector');
    assert.equal(messages[0].payload.success, true);
    assert.doesNotMatch(JSON.stringify({ messages, logs }), /dummy-key/);
});

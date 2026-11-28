/**
 * @title BTHome switch link - receiver
 * @description Listens for the encrypted BTHome advertisement sent by
 *   bthome-switch-link-sender.shelly.js and makes this device's switch or
 *   light follow the sender over Bluetooth, with no Wi-Fi between them.
 *   Requires firmware 2.0.0 or newer.
 * @status production
 * @link https://github.com/ALLTERCO/shelly-script-examples/blob/main/ble/bthome-switch-link-receiver.shelly.js
 */

/**
 * BTHome switch link - receiver
 *
 * Runs a passive Bluetooth scan filtered to BTHome service data (UUID fcd2),
 * keeps only packets from CONFIG.senderAddr, decrypts them with CONFIG.key
 * and reads the binary sensor "power" (object id 0x10, true = on).
 *
 * The output is set only when the sender's state changes. Between changes
 * this device can still be switched locally, and the sender's repeated
 * packets do not undo that.
 *
 * Requirements:
 * - Firmware 2.0.0 or newer, mains-powered Gen3 or Gen4 device with scripting
 * - Bluetooth scanning is not available on Gen4 devices in Zigbee mode
 *
 * Tested 2026-11-28 on firmware 2.2.0: Shelly Dimmer 0/1-10V PM Gen3
 * (receiver) following a Shelly 1PM Gen4 (sender), encrypted. 8 of 8 state
 * changes followed, 7 within 0.3 to 1.4 s and one after 7.6 s, at -71 to
 * -82 dBm. Not tested: unencrypted mode, behavior after a reboot, several
 * senders at once.
 *
 * @see https://bthome.io/format/
 */

// ============================================================================
// CONFIGURATION
// ============================================================================

let CONFIG = {
  // Bluetooth address of the sender. The sender script prints it at start
  // (drop the ",p" suffix). It differs from the sender's Wi-Fi MAC.
  senderAddr: 'aa:bb:cc:dd:ee:ff',
  // 'switch' for relays and plugs, 'light' for dimmers
  component: 'switch',
  // Which output on this device to control
  id: 0,
  // Must match CONFIG.key in the sender. Set to '' if the sender is
  // unencrypted.
  key: '000102030405060708090a0b0c0d0e0f',
};

let BTHOME_UUID = 'fcd2';
// BTHome binary sensor "power": true = on
let OBJ_POWER = 0x10;

// ============================================================================
// STATE
// ============================================================================

let sender = CONFIG.senderAddr.toLowerCase();
// Last state received from the sender
let lastRemote = null;

// ============================================================================
// EVENT HANDLERS
// ============================================================================

function onScan(event, result) {
  if (event !== BLE.Scanner.SCAN_RESULT) return;
  if (!result.addr || result.addr.toLowerCase() !== sender) return;
  if (!result.service_data || !result.service_data[BTHOME_UUID]) return;

  let data = result.service_data[BTHOME_UUID];
  let values = CONFIG.key
    ? BTHome.parseData(data, result.addr, CONFIG.key)
    : BTHome.parseData(data);
  // Wrong key, or not valid BTHome
  if (values === null) return;

  for (let i = 0; i < values.length; i++) {
    if (values[i].objID !== OBJ_POWER) continue;
    let on = values[i].val === true || values[i].val === 1;

    // Act only when the sender's state changes, so this device can still be
    // switched locally between changes.
    if (on === lastRemote) return;
    lastRemote = on;

    let method = CONFIG.component === 'light' ? 'Light.Set' : 'Switch.Set';
    Shelly.call(method, { id: CONFIG.id, on: on }, function (res, err, msg) {
      if (err) print(method + ' failed: ' + msg);
    });
    print('Sender is ' + (on ? 'on' : 'off') + ', rssi ' + result.rssi);
    return;
  }
}

// ============================================================================
// INITIALIZATION
// ============================================================================

function init() {
  let started = BLE.Scanner.start(
    {
      duration_ms: BLE.Scanner.INFINITE_SCAN,
      active: false,
      filters: [{ serviceData: { service: BTHOME_UUID } }],
    },
    onScan
  );

  if (started === null) {
    print('Bluetooth scan failed to start');
  } else {
    print('BTHome receiver listening for ' + sender);
  }
}

init();

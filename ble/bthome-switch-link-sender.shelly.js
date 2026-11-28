/**
 * @title BTHome switch link - sender
 * @description Broadcasts this device's switch or light state as an encrypted
 *   BTHome advertisement so another Shelly can follow it over Bluetooth, with
 *   no Wi-Fi between them. Pair with bthome-switch-link-receiver.shelly.js.
 *   Requires firmware 2.0.0 or newer.
 * @status production
 * @link https://github.com/ALLTERCO/shelly-script-examples/blob/main/ble/bthome-switch-link-sender.shelly.js
 */

/**
 * BTHome switch link - sender
 *
 * Builds a BTHome v2 packet holding one object, the binary sensor "power"
 * (object id 0x10, true = on), and broadcasts it:
 * - at once, every time the output changes
 * - again every CONFIG.repeatMs, so a missed packet corrects itself
 *
 * The receiver needs this device's Bluetooth address. The script prints it at
 * start. It is not the same as the Wi-Fi MAC address.
 *
 * Requirements:
 * - Firmware 2.0.0 or newer, mains-powered Gen3 or Gen4 device with scripting
 * - Not available on Gen4 devices running in Zigbee mode
 *
 * Notes:
 * - Each BLE.advertiseOnce() call broadcasts for about 3 seconds and replaces
 *   any advertisement another script on this device is sending.
 * - With CONFIG.key set to '' the packet is sent unencrypted, and anyone
 *   nearby could imitate this device. Unencrypted mode has not been tested.
 *
 * Tested 2026-11-28 on firmware 2.2.0: Shelly 1PM Gen4 (sender) to
 * Shelly Dimmer 0/1-10V PM Gen3 (receiver), encrypted. 8 of 8 state changes
 * followed, 7 within 0.3 to 1.4 s and one after 7.6 s, at -71 to -82 dBm.
 * Not tested: behavior after a reboot, several senders at once.
 *
 * @see https://bthome.io/format/
 */

// ============================================================================
// CONFIGURATION
// ============================================================================

let CONFIG = {
  // 'switch' for relays and plugs, 'light' for dimmers
  component: 'switch',
  // Which output on this device to report
  id: 0,
  // Re-broadcast interval in milliseconds; keep at 1500 or more
  repeatMs: 10000,
  // AES-128 key as 32 hex characters. CHANGE THIS VALUE and use the same key
  // in the receiver. Set to '' to broadcast unencrypted.
  key: '000102030405060708090a0b0c0d0e0f',
};

// BTHome binary sensor "power": true = on
let OBJ_POWER = 0x10;

// ============================================================================
// MAIN LOGIC
// ============================================================================

function broadcast() {
  let st = Shelly.getComponentStatus(CONFIG.component, CONFIG.id);
  if (!st) {
    print(CONFIG.component + ':' + CONFIG.id + ' not found');
    return;
  }

  BTHome.DataBuilder.reset();
  if (!BTHome.DataBuilder.addObject(OBJ_POWER, st.output === true)) {
    print('BTHome object rejected');
    return;
  }
  let payload = CONFIG.key
    ? BTHome.DataBuilder.buildEncrypted(CONFIG.key)
    : BTHome.DataBuilder.build();
  if (payload === null) {
    print('BTHome encryption failed');
    return;
  }

  BLE.AdvBuilder.reset();
  if (!BLE.AdvBuilder.addBTHomeServiceData(payload)) {
    print('Advertisement too long');
    return;
  }
  if (!BLE.advertiseOnce(BLE.AdvBuilder.build())) {
    print('Advertise failed');
  }
}

// ============================================================================
// EVENT HANDLERS
// ============================================================================

// Broadcast as soon as the output changes.
Shelly.addStatusHandler(function (ev) {
  if (ev.component !== CONFIG.component + ':' + CONFIG.id) return;
  if (!ev.delta || typeof ev.delta.output !== 'boolean') return;
  broadcast();
});

// ============================================================================
// INITIALIZATION
// ============================================================================

function init() {
  // Repeat the current state so a missed packet corrects itself.
  Timer.set(CONFIG.repeatMs, true, broadcast);
  broadcast();
  print(
    'BTHome sender running. Bluetooth address: ' +
      Shelly.getComponentStatus('ble').addr
  );
}

init();

export function audioInputDevices(devices = []) {
  return devices.filter(device => device?.kind === 'audioinput' && device.deviceId)
}

export function selectPreferredMicrophone(devices = [], savedDeviceId = '') {
  const inputs = audioInputDevices(devices)
  if (!inputs.length) return null
  const saved = inputs.find(device => device.deviceId === savedDeviceId)
  if (saved) return saved
  const microphoneArray = inputs.find(device => /麦克风阵列|microphone array|intel.*(microphone|mic)|数字麦克风/i.test(device.label || ''))
  return microphoneArray || inputs.find(device => device.deviceId === 'default') || inputs[0]
}

export function microphoneConstraints(deviceId = '') {
  return {
    channelCount: 1,
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: false,
    ...(deviceId && deviceId !== 'default' ? { deviceId: { exact: deviceId } } : {})
  }
}

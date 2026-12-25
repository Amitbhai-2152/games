const CONFIG_KEYS = ['aiSeats', 'jailRentAllowed', 'playerCount', 'progressiveElimination', 'startingCash'];
const STARTING_CASH = new Set([15000, 25000, 40000]);

export function validateRoomConfiguration(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid room configuration');
  const keys = Object.keys(value).sort();
  if (keys.length !== CONFIG_KEYS.length || keys.some((key, index) => key !== CONFIG_KEYS[index])) {
    throw new Error('Invalid room configuration fields');
  }
  if (!Number.isInteger(value.playerCount) || value.playerCount < 2 || value.playerCount > 8 ||
    !STARTING_CASH.has(value.startingCash) || typeof value.jailRentAllowed !== 'boolean' ||
    typeof value.progressiveElimination !== 'boolean' || !Array.isArray(value.aiSeats)) {
    throw new Error('Invalid room configuration values');
  }
  if (value.aiSeats.length >= value.playerCount ||
    value.aiSeats.some(seat => !Number.isInteger(seat) || seat < 0 || seat >= value.playerCount) ||
    new Set(value.aiSeats).size !== value.aiSeats.length) {
    throw new Error('Invalid AI seat allocation');
  }
  return value;
}

export function validateReadyRoomRoster(configuration, members, hostId) {
  const config = validateRoomConfiguration(configuration);
  if (!Array.isArray(members) || members.length !== config.playerCount - config.aiSeats.length) {
    throw new Error('Room is not ready');
  }
  const occupied = new Set();
  for (const member of members) {
    if (!member || member.ready !== true || typeof member.user_id !== 'string' ||
      !Number.isInteger(member.seat) || member.seat < 0 || member.seat >= config.playerCount ||
      config.aiSeats.includes(member.seat) || occupied.has(member.seat)) {
      throw new Error('Room human seats are invalid or not ready');
    }
    occupied.add(member.seat);
  }
  if (!members.some(member => member.user_id === hostId)) throw new Error('Room host is not a member');
  return config;
}

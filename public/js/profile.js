import { playerProfile, setPlayerProfile } from './state.js';
import { updateProfileUI } from './ui.js';

const LOGIN_ENDPOINT = '/api/login';
const PROFILE_ENDPOINT = '/api/profile';

async function postJson(url, payload) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  let data = {};
  try {
    data = await response.json();
  } catch (err) {
    data = {};
  }

  if (!response.ok) {
    const message = data.error || `HTTP ${response.status}`;
    throw new Error(message);
  }

  return data;
}

export async function loginPlayer(rawId) {
  const playerId = String(rawId || '').trim();
  if (!playerId) {
    throw new Error('请输入玩家 ID');
  }

  const data = await postJson(LOGIN_ENDPOINT, { playerId });
  if (!data.profile) {
    throw new Error('登录失败');
  }

  setPlayerProfile(data.profile);
  updateProfileUI(data.profile);
  return { profile: data.profile, bonus: data.bonus };
}

export async function buyItem(itemId, cost) {
  if (!playerProfile) {
    console.error('[DEBUG] buyItem failed: No player profile');
    return false;
  }
  
  console.log(`[DEBUG] buyItem sending request for ${itemId}, cost: ${cost}`);
  try {
    const data = await postJson('/api/buy', {
      playerId: playerProfile.id,
      itemId,
      cost
    });
    
    console.log('[DEBUG] buyItem response:', data);

    if (data.success && data.profile) {
      setPlayerProfile(data.profile);
      updateProfileUI(data.profile);
      return true;
    }
    return false;
  } catch (err) {
    console.warn('购买失败:', err.message);
    console.error('[DEBUG] buyItem error:', err);
    return false;
  }
}

export async function updateProfile(patch = {}) {
  if (!playerProfile) return null;

  const nextProfile = { ...playerProfile, ...patch };
  setPlayerProfile(nextProfile);
  updateProfileUI(nextProfile);

  try {
    const data = await postJson(PROFILE_ENDPOINT, {
      playerId: nextProfile.id,
      ...patch,
    });
    if (data.profile) {
      setPlayerProfile(data.profile);
      updateProfileUI(data.profile);
      return data.profile;
    }
  } catch (err) {
    console.warn('保存档案失败:', err.message);
  }

  return nextProfile;
}

export async function spendCoins(amount) {
  if (!playerProfile) return null;
  const cost = Number(amount);
  if (!Number.isFinite(cost) || cost <= 0) return playerProfile;
  const nextCoins = Math.max(0, Math.floor(playerProfile.coins - cost));
  return updateProfile({ coins: nextCoins });
}

export async function buyTank(tankId, cost) {
  if (!playerProfile) {
    console.error('[DEBUG] buyTank failed: No player profile');
    return false;
  }
  
  console.log(`[DEBUG] buyTank sending request for ${tankId}, cost: ${cost}`);
  try {
    const data = await postJson('/api/buyTank', {
      playerId: playerProfile.id,
      tankId,
      cost
    });
    
    console.log('[DEBUG] buyTank response:', data);

    if (data.success && data.profile) {
      setPlayerProfile(data.profile);
      updateProfileUI(data.profile);
      return true;
    }
    return false;
  } catch (err) {
    console.warn('购买坦克失败:', err.message);
    console.error('[DEBUG] buyTank error:', err);
    return false;
  }
}

export function getPlayerProfile() {
  return playerProfile;
}

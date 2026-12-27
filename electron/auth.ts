import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getDataDir, readImageAsDataUrl } from './store';
import type { UserProfile } from './types';

interface StoredAccount {
  uid: string;
  username: string; // login account name
  displayId: string; // customizable user ID / display handle
  avatarPath?: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

interface AuthRegistry {
  accounts: StoredAccount[];
  rememberedUid: string | null;
}

let activeUid: string | null = null;

function getAuthFilePath(): string {
  return path.join(getDataDir(), 'accounts.json');
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const actual = hashPassword(password, salt);
  const a = Buffer.from(actual, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function loadRegistry(): AuthRegistry {
  const filePath = getAuthFilePath();
  if (!fs.existsSync(filePath)) {
    return { accounts: [], rememberedUid: null };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Partial<AuthRegistry>;
    return {
      accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
      rememberedUid: parsed.rememberedUid ?? null,
    };
  } catch {
    return { accounts: [], rememberedUid: null };
  }
}

function saveRegistry(registry: AuthRegistry): void {
  const filePath = getAuthFilePath();
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(registry, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

function toProfile(acc: StoredAccount): UserProfile {
  let avatarDataUrl: string | undefined;
  if (acc.avatarPath) {
    avatarDataUrl = readImageAsDataUrl(acc.avatarPath) || undefined;
    // Also check relative filename inside current avatars folder after a storage path move
    if (!avatarDataUrl) {
      const movedPath = path.join(getDataDir(), 'avatars', path.basename(acc.avatarPath));
      avatarDataUrl = readImageAsDataUrl(movedPath) || undefined;
    }
  }
  return {
    uid: acc.uid,
    username: acc.username,
    displayId: acc.displayId,
    avatarPath: acc.avatarPath,
    avatarDataUrl,
    createdAt: acc.createdAt,
  };
}

export function getActiveUid(): string | null {
  return activeUid;
}

export function getAuthStatus(): {
  hasAccounts: boolean;
  user: UserProfile | null;
  knownUsernames: string[];
} {
  const reg = loadRegistry();
  if (!activeUid && reg.rememberedUid) {
    const remembered = reg.accounts.find((a) => a.uid === reg.rememberedUid);
    if (remembered) {
      activeUid = remembered.uid;
    }
  }
  const current = activeUid ? reg.accounts.find((a) => a.uid === activeUid) || null : null;
  return {
    hasAccounts: reg.accounts.length > 0,
    user: current ? toProfile(current) : null,
    knownUsernames: reg.accounts.map((a) => a.username),
  };
}

export function registerAccount(params: {
  username: string;
  password: string;
  displayId?: string;
  remember?: boolean;
}): UserProfile {
  const username = (params.username || '').trim();
  const password = params.password || '';
  const displayId = (params.displayId || '').trim() || username;

  if (username.length < 2) {
    throw new Error('账号长度至少需要 2 个字符');
  }
  if (password.length < 4) {
    throw new Error('密码长度至少需要 4 位');
  }

  const reg = loadRegistry();
  const exists = reg.accounts.some(
    (a) => a.username.toLowerCase() === username.toLowerCase()
  );
  if (exists) {
    throw new Error('该账号已被注册，请直接登录或更换一个账号名');
  }

  const now = new Date().toISOString();
  const salt = crypto.randomBytes(16).toString('hex');
  const uid = `u_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const isFirstAccount = reg.accounts.length === 0;

  const newAcc: StoredAccount = {
    uid,
    username,
    displayId,
    salt,
    passwordHash: hashPassword(password, salt),
    createdAt: now,
    updatedAt: now,
  };

  // If upgrading from legacy single-user store, attach it to the first registered account
  if (isFirstAccount) {
    const legacyStore = path.join(getDataDir(), 'luminalab-store.json');
    const userStore = path.join(getDataDir(), `store-${uid}.json`);
    if (fs.existsSync(legacyStore) && !fs.existsSync(userStore)) {
      try {
        fs.copyFileSync(legacyStore, userStore);
      } catch {
        // ignore
      }
    }
  }

  reg.accounts.push(newAcc);
  reg.rememberedUid = params.remember ? uid : null;
  saveRegistry(reg);
  activeUid = uid;
  return toProfile(newAcc);
}

export function loginAccount(params: {
  username: string;
  password: string;
  remember?: boolean;
}): UserProfile {
  const username = (params.username || '').trim();
  const password = params.password || '';
  const reg = loadRegistry();

  const acc = reg.accounts.find(
    (a) => a.username.toLowerCase() === username.toLowerCase()
  );
  if (!acc || !verifyPassword(password, acc.salt, acc.passwordHash)) {
    throw new Error('账号或密码不正确，请检查后重试');
  }

  reg.rememberedUid = params.remember ? acc.uid : null;
  saveRegistry(reg);
  activeUid = acc.uid;
  return toProfile(acc);
}

export function logoutAccount(): void {
  const reg = loadRegistry();
  reg.rememberedUid = null;
  saveRegistry(reg);
  activeUid = null;
}

export function updateProfile(params: {
  displayId?: string;
  username?: string;
  avatarPath?: string | null;
}): UserProfile {
  if (!activeUid) {
    throw new Error('当前未登录');
  }
  const reg = loadRegistry();
  const acc = reg.accounts.find((a) => a.uid === activeUid);
  if (!acc) {
    throw new Error('账号信息不存在');
  }

  if (params.displayId !== undefined) {
    const nextId = params.displayId.trim();
    if (!nextId) {
      throw new Error('个人 ID 不能为空');
    }
    acc.displayId = nextId;
  }

  if (params.username !== undefined) {
    const nextUsername = params.username.trim();
    if (nextUsername.length < 2) {
      throw new Error('登录账号至少需要 2 个字符');
    }
    const conflict = reg.accounts.some(
      (a) => a.uid !== acc.uid && a.username.toLowerCase() === nextUsername.toLowerCase()
    );
    if (conflict) {
      throw new Error('该登录账号名已被占用，请更换');
    }
    acc.username = nextUsername;
  }

  if (params.avatarPath !== undefined) {
    acc.avatarPath = params.avatarPath || undefined;
  }

  acc.updatedAt = new Date().toISOString();
  saveRegistry(reg);
  return toProfile(acc);
}

export function changePassword(params: {
  oldPassword: string;
  newPassword: string;
}): void {
  if (!activeUid) {
    throw new Error('当前未登录');
  }
  if ((params.newPassword || '').length < 4) {
    throw new Error('新密码长度至少需要 4 位');
  }

  const reg = loadRegistry();
  const acc = reg.accounts.find((a) => a.uid === activeUid);
  if (!acc) {
    throw new Error('账号信息不存在');
  }

  if (!verifyPassword(params.oldPassword || '', acc.salt, acc.passwordHash)) {
    throw new Error('原密码不正确');
  }

  const salt = crypto.randomBytes(16).toString('hex');
  acc.salt = salt;
  acc.passwordHash = hashPassword(params.newPassword, salt);
  acc.updatedAt = new Date().toISOString();
  saveRegistry(reg);
}

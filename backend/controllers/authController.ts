import type { NextFunction, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { dbStore } from '../services/dbStore';
import {
  DEMO_USER_EMAIL,
  ensureDemoUserAndSeed,
} from '../services/seedService';
import { signAuthToken, type AuthenticatedRequest } from '../middleware/auth';

interface UserRecord {
  _id: string;
  name: string;
  email: string;
  passwordHash: string;
  dailyFocusCapacityMinutes: number;
  isDemo?: boolean;
}

export async function register(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { name, email, password, dailyFocusCapacityMinutes } = req.body as {
      name: string;
      email: string;
      password: string;
      dailyFocusCapacityMinutes?: number;
    };

    const normalizedEmail = email.toLowerCase().trim();
    const existing = await dbStore.findOne<UserRecord>('users', {
      email: normalizedEmail,
    });
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const created = await dbStore.create<UserRecord>('users', {
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      dailyFocusCapacityMinutes: dailyFocusCapacityMinutes ?? 480,
      isDemo: false,
    });

    const token = signAuthToken({
      id: created._id,
      email: created.email,
      name: created.name,
    });

    res.status(201).json({
      token,
      user: {
        id: created._id,
        name: created.name,
        email: created.email,
        dailyFocusCapacityMinutes: created.dailyFocusCapacityMinutes,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function login(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email, password } = req.body as {
      email: string;
      password: string;
    };
    const normalizedEmail = email.toLowerCase().trim();
    const user = await dbStore.findOne<UserRecord>('users', {
      email: normalizedEmail,
    });
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = signAuthToken({
      id: user._id,
      email: user.email,
      name: user.name,
    });

    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        dailyFocusCapacityMinutes: user.dailyFocusCapacityMinutes,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function demoLogin(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await ensureDemoUserAndSeed();
    const demoUser = await dbStore.findOne<UserRecord>('users', {
      email: DEMO_USER_EMAIL,
    });

    if (!demoUser) {
      res.status(500).json({ error: 'Demo workspace initialization failed.' });
      return;
    }

    const token = signAuthToken({
      id: demoUser._id,
      email: demoUser.email,
      name: demoUser.name,
    });

    res.json({
      token,
      user: {
        id: demoUser._id,
        name: demoUser.name,
        email: demoUser.email,
        dailyFocusCapacityMinutes: demoUser.dailyFocusCapacityMinutes,
        isDemo: true,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function me(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await dbStore.findById<UserRecord>('users', req.user!.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        dailyFocusCapacityMinutes: user.dailyFocusCapacityMinutes,
      },
    });
  } catch (err) {
    next(err);
  }
}

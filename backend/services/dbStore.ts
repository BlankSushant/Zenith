import fs from 'node:fs';
import path from 'node:path';
import mongoose, { type Model } from 'mongoose';
import { UserModel } from '../models/User';
import { TaskModel } from '../models/Task';
import { TaskActivityModel } from '../models/TaskActivity';
import { HabitModel } from '../models/Habit';
import { HabitCompletionModel } from '../models/HabitCompletion';
import { EventModel } from '../models/Event';
import { ScheduleItemModel } from '../models/ScheduleItem';
import { ReminderModel } from '../models/Reminder';
import { ConversationModel } from '../models/Conversation';
import { MessageModel } from '../models/Message';

export type CollectionName =
  | 'users'
  | 'tasks'
  | 'taskActivities'
  | 'habits'
  | 'habitCompletions'
  | 'events'
  | 'scheduleItems'
  | 'reminders'
  | 'conversations'
  | 'messages';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const MODEL_MAP: Record<CollectionName, Model<any>> = {
  users: UserModel,
  tasks: TaskModel,
  taskActivities: TaskActivityModel,
  habits: HabitModel,
  habitCompletions: HabitCompletionModel,
  events: EventModel,
  scheduleItems: ScheduleItemModel,
  reminders: ReminderModel,
  conversations: ConversationModel,
  messages: MessageModel,
};

type PlainRecord = Record<string, unknown> & {
  _id: string;
  createdAt?: string;
  updatedAt?: string;
};

type MockStore = Record<CollectionName, PlainRecord[]>;

const DATA_DIR = path.resolve(process.cwd(), '.data');
const MOCK_DB_FILE = path.join(DATA_DIR, 'mock-db.json');

const EMPTY_STORE: MockStore = {
  users: [],
  tasks: [],
  taskActivities: [],
  habits: [],
  habitCompletions: [],
  events: [],
  scheduleItems: [],
  reminders: [],
  conversations: [],
  messages: [],
};

let memoryStore: MockStore | null = null;

export function isMongoConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export async function syncDatabaseIndexes(): Promise<void> {
  if (!isMongoConnected()) return;
  for (const [name, Model] of Object.entries(MODEL_MAP)) {
    try {
      await Model.syncIndexes();
    } catch (err) {
      console.warn(
        `[dbStore] syncIndexes skipped for ${name}:`,
        (err as Error).message
      );
    }
  }
}

function loadMockStore(): MockStore {
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(MOCK_DB_FILE)) {
      const raw = fs.readFileSync(MOCK_DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<MockStore>;
      memoryStore = {
        users: parsed.users || [],
        tasks: parsed.tasks || [],
        taskActivities: parsed.taskActivities || [],
        habits: parsed.habits || [],
        habitCompletions: parsed.habitCompletions || [],
        events: parsed.events || [],
        scheduleItems: parsed.scheduleItems || [],
        reminders: parsed.reminders || [],
        conversations: parsed.conversations || [],
        messages: parsed.messages || [],
      };
      return memoryStore;
    }
  } catch (err) {
    console.warn('[dbStore] Failed reading mock-db.json, initializing fresh:', err);
  }
  memoryStore = structuredClone(EMPTY_STORE);
  return memoryStore;
}

function persistMockStore(store: MockStore): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(MOCK_DB_FILE, JSON.stringify(store, null, 2), 'utf-8');
}

function normalizeValue(val: unknown): unknown {
  if (val instanceof mongoose.Types.ObjectId) return val.toString();
  if (val instanceof Date) return val.toISOString();
  if (Array.isArray(val)) return val.map(normalizeValue);
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = normalizeValue(v);
    }
    return out;
  }
  return val;
}

function toPlain(doc: unknown): PlainRecord {
  if (!doc) return doc as PlainRecord;
  const raw =
    typeof (doc as { toObject?: () => unknown }).toObject === 'function'
      ? (doc as { toObject: () => Record<string, unknown> }).toObject()
      : (doc as Record<string, unknown>);
  return normalizeValue(raw) as PlainRecord;
}

function matchesFilter(
  record: PlainRecord,
  filter: Record<string, unknown>
): boolean {
  for (const [key, expected] of Object.entries(filter)) {
    const actual = record[key];
    if (
      expected &&
      typeof expected === 'object' &&
      !Array.isArray(expected) &&
      !(expected instanceof Date)
    ) {
      const ops = expected as Record<string, unknown>;
      if ('$in' in ops && Array.isArray(ops.$in)) {
        if (!ops.$in.map(String).includes(String(actual))) return false;
      }
      if ('$gte' in ops && ops.$gte !== undefined) {
        if (String(actual) < String(ops.$gte)) return false;
      }
      if ('$lte' in ops && ops.$lte !== undefined) {
        if (String(actual) > String(ops.$lte)) return false;
      }
      continue;
    }
    if (String(actual ?? '') !== String(expected ?? '')) {
      return false;
    }
  }
  return true;
}

export const dbStore = {
  async find<T = PlainRecord>(
    collection: CollectionName,
    filter: Record<string, unknown> = {},
    sort?: Record<string, 1 | -1>
  ): Promise<T[]> {
    const Model = MODEL_MAP[collection];
    if (isMongoConnected()) {
      let query = Model.find(filter);
      if (sort) query = query.sort(sort);
      const docs = await query.exec();
      return docs.map((d) => toPlain(d) as T);
    }

    const store = loadMockStore();
    let results = store[collection].filter((item) =>
      matchesFilter(item, filter)
    );
    if (sort) {
      const entries = Object.entries(sort);
      results = [...results].sort((a, b) => {
        for (const [field, dir] of entries) {
          const av = String(a[field] ?? '');
          const bv = String(b[field] ?? '');
          if (av < bv) return dir === 1 ? -1 : 1;
          if (av > bv) return dir === 1 ? 1 : -1;
        }
        return 0;
      });
    }
    return structuredClone(results) as T[];
  },

  async findOne<T = PlainRecord>(
    collection: CollectionName,
    filter: Record<string, unknown>
  ): Promise<T | null> {
    const Model = MODEL_MAP[collection];
    if (isMongoConnected()) {
      const doc = await Model.findOne(filter).exec();
      return doc ? (toPlain(doc) as T) : null;
    }
    const store = loadMockStore();
    const found = store[collection].find((item) => matchesFilter(item, filter));
    return found ? (structuredClone(found) as T) : null;
  },

  async findById<T = PlainRecord>(
    collection: CollectionName,
    id: string
  ): Promise<T | null> {
    const Model = MODEL_MAP[collection];
    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const doc = await Model.findById(id).exec();
      return doc ? (toPlain(doc) as T) : null;
    }
    const store = loadMockStore();
    const found = store[collection].find((item) => item._id === id);
    return found ? (structuredClone(found) as T) : null;
  },

  async create<T = PlainRecord>(
    collection: CollectionName,
    data: Record<string, unknown>
  ): Promise<T> {
    const Model = MODEL_MAP[collection];
    if (isMongoConnected()) {
      const created = await Model.create(data);
      return toPlain(created) as T;
    }

    const doc = new Model(data);
    const validationError = doc.validateSync();
    if (validationError) {
      throw validationError;
    }
    const now = new Date().toISOString();
    const plain = toPlain(doc);
    plain.createdAt = plain.createdAt || now;
    plain.updatedAt = plain.updatedAt || now;

    const store = loadMockStore();
    store[collection].push(plain);
    persistMockStore(store);
    return structuredClone(plain) as T;
  },

  async updateById<T = PlainRecord>(
    collection: CollectionName,
    id: string,
    updates: Record<string, unknown>
  ): Promise<T | null> {
    const Model = MODEL_MAP[collection];
    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const updated = await Model.findByIdAndUpdate(
        id,
        { $set: updates },
        { returnDocument: 'after', runValidators: true }
      ).exec();
      return updated ? (toPlain(updated) as T) : null;
    }

    const store = loadMockStore();
    const index = store[collection].findIndex((item) => item._id === id);
    if (index === -1) return null;

    const merged = {
      ...store[collection][index],
      ...updates,
      _id: id,
    };
    const doc = new Model(merged);
    const validationError = doc.validateSync();
    if (validationError) {
      throw validationError;
    }
    const plain = toPlain(doc);
    plain.createdAt = store[collection][index].createdAt;
    plain.updatedAt = new Date().toISOString();
    store[collection][index] = plain;
    persistMockStore(store);
    return structuredClone(plain) as T;
  },

  async deleteById(collection: CollectionName, id: string): Promise<boolean> {
    const Model = MODEL_MAP[collection];
    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) return false;
      const res = await Model.findByIdAndDelete(id).exec();
      return Boolean(res);
    }

    const store = loadMockStore();
    const before = store[collection].length;
    store[collection] = store[collection].filter((item) => item._id !== id);
    if (store[collection].length !== before) {
      persistMockStore(store);
      return true;
    }
    return false;
  },

  async deleteMany(
    collection: CollectionName,
    filter: Record<string, unknown>
  ): Promise<number> {
    const Model = MODEL_MAP[collection];
    if (isMongoConnected()) {
      const res = await Model.deleteMany(filter).exec();
      return res.deletedCount || 0;
    }

    const store = loadMockStore();
    const before = store[collection].length;
    store[collection] = store[collection].filter(
      (item) => !matchesFilter(item, filter)
    );
    const deleted = before - store[collection].length;
    if (deleted > 0) {
      persistMockStore(store);
    }
    return deleted;
  },

  async count(
    collection: CollectionName,
    filter: Record<string, unknown> = {}
  ): Promise<number> {
    const Model = MODEL_MAP[collection];
    if (isMongoConnected()) {
      return Model.countDocuments(filter).exec();
    }
    const store = loadMockStore();
    return store[collection].filter((item) => matchesFilter(item, filter))
      .length;
  },
};

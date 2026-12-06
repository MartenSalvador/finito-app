import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';

const projectId = 'demo-finito';
const documentsUrl = `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents`;
const SERVER_TIMESTAMP = Symbol('serverTimestamp');
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

function authToken(uid, customClaims = {}) {
  const now = Math.floor(Date.now() / 1000);
  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode({
    iss: `https://securetoken.google.com/${projectId}`,
    aud: projectId,
    auth_time: now,
    user_id: uid,
    sub: uid,
    iat: now,
    exp: now + 3600,
    email: `${uid}@example.com`,
    email_verified: true,
    firebase: { sign_in_provider: 'password' },
    ...customClaims,
  })}.`;
}

function firestoreValue(value) {
  if (value === null) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  }
  if (value && typeof value.timestampValue === 'string') {
    return { timestampValue: value.timestampValue };
  }
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map(firestoreValue) } };
  }
  return {
    mapValue: {
      fields: Object.fromEntries(
        Object.entries(value).map(([key, item]) => [key, firestoreValue(item)])
      ),
    },
  };
}

async function request(path, { uid, claims, token, method = 'GET', body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (uid) headers.Authorization = `Bearer ${authToken(uid, claims)}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(`${documentsUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text ? JSON.parse(text) : null,
  };
}

async function write(
  path,
  data,
  { uid, claims, token = 'owner', updateMask } = {}
) {
  const entries = Object.entries(data).filter(
    ([, value]) => value !== SERVER_TIMESTAMP
  );
  const update = {
    name: `projects/${projectId}/databases/(default)/documents/${path}`,
    fields: Object.fromEntries(
      entries.map(([key, value]) => [key, firestoreValue(value)])
    ),
  };
  const writeOperation = { update };
  if (updateMask) writeOperation.updateMask = { fieldPaths: updateMask };
  const timestampFields = Object.keys(data).filter(
    (key) => data[key] === SERVER_TIMESTAMP
  );
  if (timestampFields.length > 0) {
    writeOperation.updateTransforms = timestampFields.map((fieldPath) => ({
      fieldPath,
      setToServerValue: 'REQUEST_TIME',
    }));
  }

  return request(':commit', {
    method: 'POST',
    uid,
    claims,
    token,
    body: { writes: [writeOperation] },
  });
}

async function create(path, data, { uid, claims } = {}) {
  const entries = Object.entries(data).filter(
    ([, value]) => value !== SERVER_TIMESTAMP
  );
  const update = {
    name: `projects/${projectId}/databases/(default)/documents/${path}`,
    fields: Object.fromEntries(
      entries.map(([key, value]) => [key, firestoreValue(value)])
    ),
  };
  const timestampFields = Object.keys(data).filter(
    (key) => data[key] === SERVER_TIMESTAMP
  );
  const writeOperation = {
    update,
    currentDocument: { exists: false },
  };
  if (timestampFields.length > 0) {
    writeOperation.updateTransforms = timestampFields.map((fieldPath) => ({
      fieldPath,
      setToServerValue: 'REQUEST_TIME',
    }));
  }
  return request(':commit', {
    method: 'POST',
    uid,
    claims,
    body: {
      writes: [writeOperation],
    },
  });
}

async function expectStatus(response, expected, description) {
  assert.equal(
    response.status,
    expected,
    `${description}: expected HTTP ${expected}, got ${response.status}: ${JSON.stringify(response.body)}`
  );
}

async function seed(path, data) {
  await expectStatus(await write(path, data), 200, `seed ${path}`);
}

await seed('publicProfiles/alice', { name: 'Alice', city: 'Test city' });
await seed('publicProfiles/bob', { name: 'Bob', city: 'Test city' });
await seed('puzzles/puzzle-alice', { userId: 'alice', title: 'Puzzle A' });
await seed('puzzles/puzzle-bob', { userId: 'bob', title: 'Puzzle B' });
const adultBirthDate = {
  timestampValue: `${new Date().getUTCFullYear() - 30}-01-01T00:00:00.000Z`,
};
const currentDate = new Date();
const cutoffYear = currentDate.getUTCFullYear() - 18;
const cutoffMonth = currentDate.getUTCMonth() + 1;
const cutoffDay =
  cutoffMonth === 2 && currentDate.getUTCDate() === 29
    ? 28
    : currentDate.getUTCDate();
const exactAgeCutoff = {
  timestampValue: `${cutoffYear}-${String(cutoffMonth).padStart(2, '0')}-${String(cutoffDay).padStart(2, '0')}T00:00:00.000Z`,
};

await expectStatus(
  await create(
    'users/alice',
    {
      name: 'Alice',
      email: 'alice@example.com',
      city: 'Test city',
      birthDate: adultBirthDate,
      acceptedTermsAt: SERVER_TIMESTAMP,
      acceptedTermsVersion: '2026-12-06',
      createdAt: { timestampValue: new Date().toISOString() },
    },
    { uid: 'alice' }
  ),
  200,
  'owner creates private profile'
);
await expectStatus(
  await create(
    'users/new-user',
    {
      name: 'New User',
      email: 'new-user@example.com',
      city: 'Test city',
      birthDate: adultBirthDate,
      acceptedTermsAt: SERVER_TIMESTAMP,
      acceptedTermsVersion: '2026-12-06',
      createdAt: { timestampValue: new Date().toISOString() },
      favorites: [],
    },
    { uid: 'new-user' }
  ),
  200,
  'user creates a valid private profile'
);
await expectStatus(
  await create(
    'users/exactly-18',
    {
      name: 'Exactly 18',
      email: 'exactly-18@example.com',
      city: 'Test city',
      birthDate: exactAgeCutoff,
      acceptedTermsAt: SERVER_TIMESTAMP,
      acceptedTermsVersion: '2026-12-06',
      createdAt: { timestampValue: new Date().toISOString() },
    },
    { uid: 'exactly-18' }
  ),
  200,
  'private profile accepts the exact 18-year age cutoff'
);
await expectStatus(
  await create(
    'users/bob',
    {
      name: 'Bob',
      email: 'bob@example.com',
      city: 'Test city',
      birthDate: adultBirthDate,
      acceptedTermsAt: SERVER_TIMESTAMP,
      acceptedTermsVersion: '2026-12-06',
      createdAt: { timestampValue: new Date().toISOString() },
    },
    { uid: 'bob' }
  ),
  200,
  'second user creates a valid private profile'
);
await expectStatus(
  await create(
    'users/underage-user',
    {
      name: 'Underage User',
      email: 'underage-user@example.com',
      city: 'Test city',
      birthDate: {
        timestampValue: `${new Date().getUTCFullYear() - 17}-01-01T00:00:00.000Z`,
      },
      acceptedTermsAt: SERVER_TIMESTAMP,
      acceptedTermsVersion: '2026-12-06',
      createdAt: { timestampValue: new Date().toISOString() },
    },
    { uid: 'underage-user' }
  ),
  403,
  'private profile rejects an underage birth date'
);
await expectStatus(
  await create(
    'users/stale-terms-user',
    {
      name: 'Stale Terms',
      email: 'stale-terms-user@example.com',
      city: 'Test city',
      birthDate: adultBirthDate,
      acceptedTermsAt: SERVER_TIMESTAMP,
      acceptedTermsVersion: 'old-version',
      createdAt: { timestampValue: new Date().toISOString() },
    },
    { uid: 'stale-terms-user' }
  ),
  403,
  'private profile requires the current terms version'
);
await seed('users/legacy-user', {
  name: 'Legacy User',
  birthDate: '1990-01-01',
  email: 'legacy-user@example.com',
  city: 'Test city',
  acceptedTermsAt: new Date().toISOString(),
  createdAt: { timestampValue: new Date().toISOString() },
});
await expectStatus(
  await write(
    'users/legacy-user',
    {
      birthDate: adultBirthDate,
      acceptedTermsAt: SERVER_TIMESTAMP,
      acceptedTermsVersion: '2026-12-06',
    },
    {
      uid: 'legacy-user',
      updateMask: ['birthDate', 'acceptedTermsAt', 'acceptedTermsVersion'],
    }
  ),
  200,
  'legacy user can convert birth date and accept current terms'
);
await expectStatus(
  await create(
    'publicProfiles/legacy-user',
    { name: 'Legacy User', city: 'Test city' },
    { uid: 'legacy-user' }
  ),
  200,
  'legacy user can access protected features after reaccepting'
);
await expectStatus(
  await create(
    'users/invalid-user',
    {
      name: 'Invalid User',
      email: 'invalid@example.com',
      city: 'Test city',
      createdAt: { timestampValue: new Date().toISOString() },
      admin: true,
    },
    { uid: 'invalid-user' }
  ),
  403,
  'private profile rejects unapproved fields'
);
await expectStatus(
  await write(
    'users/alice',
    { isAdmin: true },
    { uid: 'alice', updateMask: ['isAdmin'] }
  ),
  403,
  'user cannot add administrative fields to a private profile'
);
await expectStatus(
  await write(
    'users/alice',
    { email: 'x'.repeat(321) },
    { uid: 'alice', updateMask: ['email'] }
  ),
  403,
  'private profile email length is restricted'
);
await expectStatus(await request('/users/alice', { uid: 'alice' }), 200, 'owner reads private profile');
await expectStatus(await request('/users/alice', { uid: 'bob' }), 403, 'other user cannot read private profile');
await expectStatus(await request('/users/alice'), 403, 'anonymous cannot read private profile');
await expectStatus(
  await request(':runQuery', {
    method: 'POST',
    uid: 'alice',
    body: { structuredQuery: { from: [{ collectionId: 'users' }] } },
  }),
  403,
  'private user collection cannot be listed'
);
console.log('PASS private profile access');

await expectStatus(await request('/publicProfiles/bob'), 200, 'public profile is readable');
await expectStatus(
  await write(
    'publicProfiles/alice',
    { name: 'Alice', email: 'alice@example.com' },
    { uid: 'alice' }
  ),
  403,
  'public profile rejects private fields'
);
await expectStatus(
  await write(
    'publicProfiles/alice',
    { lat: 53.05 },
    { uid: 'alice', updateMask: ['lat'] }
  ),
  403,
  'public profile cannot expose coordinates'
);
await expectStatus(
  await write(
    'publicProfiles/alice',
    { rating: 5 },
    { uid: 'alice', updateMask: ['rating'] }
  ),
  403,
  'user cannot set their own public rating'
);
console.log('PASS public profile field allowlist');

const validPuzzle = {
  userId: 'alice',
  userName: 'Alice',
  city: 'Test city',
  latBucket: 5305,
  lonBucket: 863,
  distanceKm: 0,
  title: 'Puzzle A',
  pieces: 500,
  status: 'Disponible',
  images: ['https://example.test/puzzle-a.jpg'],
  image: 'https://example.test/puzzle-a.jpg',
  description: '',
  createdAt: { timestampValue: new Date().toISOString() },
};
await expectStatus(
  await create('puzzles/puzzle-valid-alice', validPuzzle, { uid: 'alice' }),
  200,
  'user creates a valid puzzle'
);
await expectStatus(
  await create(
    'puzzles/puzzle-unverified-alice',
    validPuzzle,
    { uid: 'alice', claims: { email_verified: false } }
  ),
  403,
  'unverified user cannot publish a puzzle'
);
await expectStatus(
  await create(
    'puzzles/puzzle-precise-location',
    { ...validPuzzle, lat: 53.0526 },
    { uid: 'alice' }
  ),
  403,
  'puzzle rejects raw precise coordinate fields'
);
await expectStatus(
  await create(
    'puzzles/puzzle-invalid-alice',
    { ...validPuzzle, title: 'x'.repeat(201) },
    { uid: 'alice' }
  ),
  403,
  'puzzle title length is restricted'
);
await expectStatus(
  await create(
    'puzzles/puzzle-private-location',
    { ...validPuzzle, cp: '12345' },
    { uid: 'alice' }
  ),
  403,
  'puzzle rejects private postal codes'
);
console.log('PASS public puzzle validation');

const completedPuzzle = {
  userId: 'alice',
  title: 'Puzzle terminado',
  pieces: 1000,
  image: 'https://example.test/completed.jpg',
  completedAt: '2026-01',
  note: '',
  createdAt: { timestampValue: new Date().toISOString() },
};
await expectStatus(
  await create('completedPuzzles/completed-alice', completedPuzzle, {
    uid: 'alice',
  }),
  200,
  'user creates a valid completed puzzle'
);
await expectStatus(
  await write(
    'completedPuzzles/completed-alice',
    { isAdmin: true },
    { uid: 'alice', updateMask: ['isAdmin'] }
  ),
  403,
  'completed puzzle rejects unapproved update fields'
);
console.log('PASS completed puzzle validation');

const trade = {
  senderId: 'alice',
  senderName: 'Alice',
  senderAvatar: '',
  receiverId: 'bob',
  receiverName: 'Bob',
  requestedPuzzleId: 'puzzle-bob',
  requestedPuzzleTitle: 'Puzzle B',
  offeredPuzzleId: 'puzzle-alice',
  offeredPuzzleTitle: 'Puzzle A',
  message: '',
  status: 'pending',
  createdAt: Date.now(),
  expiresAt: Date.now() + 60_000,
  serverCreatedAt: { timestampValue: new Date().toISOString() },
};
await expectStatus(await write('trades/trade-ab', trade, { uid: 'alice' }), 200, 'sender creates valid trade');
await expectStatus(
  await write(
    'trades/trade-tampered',
    { ...trade, senderId: 'bob' },
    { uid: 'alice' }
  ),
  403,
  'sender cannot create a trade for another user'
);
const unfilteredTrades = await request(':runQuery', {
  method: 'POST',
  uid: 'alice',
  body: { structuredQuery: { from: [{ collectionId: 'trades' }] } },
});
await expectStatus(unfilteredTrades, 403, 'unfiltered trade query is denied');
const participantTrades = await request(':runQuery', {
  method: 'POST',
  uid: 'alice',
  body: {
    structuredQuery: {
      from: [{ collectionId: 'trades' }],
      where: {
        compositeFilter: {
          op: 'OR',
          filters: [
            {
              fieldFilter: {
                field: { fieldPath: 'senderId' },
                op: 'EQUAL',
                value: { stringValue: 'alice' },
              },
            },
            {
              fieldFilter: {
                field: { fieldPath: 'receiverId' },
                op: 'EQUAL',
                value: { stringValue: 'alice' },
              },
            },
          ],
        },
      },
    },
  },
});
await expectStatus(participantTrades, 200, 'participant trade query is allowed');
assert.equal(
  (Array.isArray(participantTrades.body) ? participantTrades.body : [])
    .filter((item) => item.document).length,
  1,
  `participant query returns one trade: ${JSON.stringify(participantTrades.body)}`
);
await expectStatus(
  await write('trades/trade-ab', { receiverId: 'charlie' }, { uid: 'bob', updateMask: ['receiverId'] }),
  403,
  'participant cannot change trade participants'
);
await expectStatus(
  await write('trades/trade-ab', { status: 'accepted' }, { uid: 'bob', updateMask: ['status'] }),
  403,
  'trade cannot be accepted without a linked proposal'
);
await expectStatus(
  await write(
    'trades/trade-ab',
    { status: 'completed', completedAt: Date.now() },
    { uid: 'bob', updateMask: ['status', 'completedAt'] }
  ),
  403,
  'participant cannot complete a pending trade'
);
await expectStatus(
  await write(
    'trades/trade-ab',
    { status: 'cancelled', cancelledAt: Date.now() },
    { uid: 'bob', updateMask: ['status', 'cancelledAt'] }
  ),
  403,
  'receiver cannot cancel the sender’s proposal'
);
await expectStatus(
  await write('trades/trade-cancel', trade, { uid: 'alice' }),
  200,
  'sender creates a second pending trade for cancellation test'
);
await expectStatus(
  await write(
    'trades/trade-cancel',
    { status: 'cancelled', cancelledAt: Date.now() },
    { uid: 'alice', updateMask: ['status', 'cancelledAt'] }
  ),
  200,
  'sender can cancel their own pending proposal'
);

const proposal = {
  id: 'proposal-ab',
  tradeId: 'trade-ab',
  senderId: 'alice',
  senderName: 'Alice',
  senderAvatar: '',
  receiverId: 'bob',
  receiverName: 'Bob',
  receiverAvatar: '',
  targetOwnerId: 'bob',
  targetOwnerName: 'Bob',
  requestedPuzzleId: 'puzzle-bob',
  offeredPuzzleId: 'puzzle-alice',
  requestedPuzzleSnapshot: {
    id: 'puzzle-bob',
    userId: 'bob',
    userName: 'Bob',
    title: 'Puzzle B',
    pieces: 500,
    images: ['https://example.test/puzzle-b.jpg'],
    status: 'Disponible',
    description: '',
    city: '',
  },
  offeredPuzzleSnapshot: {
    id: 'puzzle-alice',
    userId: 'alice',
    userName: 'Alice',
    title: 'Puzzle A',
    pieces: 1000,
    images: ['https://example.test/puzzle-a.jpg'],
    status: 'Disponible',
    description: '',
    city: '',
  },
  puzzleTargetTitle: 'Puzzle B',
  puzzleOfferedTitle: 'Puzzle A',
  status: 'accepted',
  read: true,
  readBy: { alice: false, bob: true },
  createdAt: Date.now(),
  serverCreatedAt: { timestampValue: new Date().toISOString() },
  messages: [],
  confirmations: { alice: false, bob: false },
};
await expectStatus(
  await write('proposals/proposal-from-sender', proposal, { uid: 'alice' }),
  403,
  'only the receiver can create the accepted proposal'
);
await expectStatus(
  await write(
    'proposals/proposal-preconfirmed',
    { ...proposal, confirmations: { alice: true, bob: true } },
    { uid: 'bob' }
  ),
  403,
  'proposal cannot be created with forged confirmations'
);
await expectStatus(
  await write(
    'proposals/proposal-invalid-puzzle-snapshot',
    {
      ...proposal,
      requestedPuzzleSnapshot: {
        ...proposal.requestedPuzzleSnapshot,
        userId: 'alice',
      },
    },
    { uid: 'bob' }
  ),
  403,
  'proposal cannot contain a puzzle snapshot owned by another user'
);
await expectStatus(
  await write(
    'proposals/proposal-system-message',
    {
      ...proposal,
      messages: [
        {
          senderId: 'system',
          sender: 'Finito',
          text: 'Intercambio completado',
          time: 'now',
          isSystem: true,
        },
      ],
    },
    { uid: 'bob' }
  ),
  403,
  'proposal cannot be created with a client-authored system message'
);
await expectStatus(
  await write('proposals/proposal-ab', proposal, { uid: 'bob' }),
  200,
  'trade participant creates linked proposal'
);
await expectStatus(
  await write(
    'trades/trade-ab',
    { status: 'accepted', chatProposalId: 'proposal-ab' },
    { uid: 'bob', updateMask: ['status', 'chatProposalId'] }
  ),
  200,
  'receiver accepts trade after creating its linked proposal'
);
await expectStatus(
  await write(
    'trades/trade-ab',
    { status: 'cancelled', cancelledAt: Date.now() },
    { uid: 'alice', updateMask: ['status', 'cancelledAt'] }
  ),
  403,
  'sender cannot cancel an accepted trade'
);
await expectStatus(
  await write(
    'trades/trade-ab',
    { status: 'completed', completedAt: Date.now() },
    { uid: 'bob', updateMask: ['status', 'completedAt'] }
  ),
  403,
  'accepted trade cannot be completed before both confirmations'
);
console.log('PASS participant-scoped trade access');
await expectStatus(
  await request('/proposals/proposal-ab', { uid: 'charlie' }),
  403,
  'non-participant cannot read proposal'
);
await expectStatus(
  await write(
    'proposals/proposal-forgery',
    { ...proposal, tradeId: 'missing-trade' },
    { uid: 'bob' }
  ),
  403,
  'proposal must link to a real participant trade'
);
await expectStatus(
  await request(':runQuery', {
    method: 'POST',
    uid: 'alice',
    body: { structuredQuery: { from: [{ collectionId: 'proposals' }] } },
  }),
  403,
  'unfiltered proposal query is denied'
);
const participantProposals = await request(':runQuery', {
  method: 'POST',
  uid: 'alice',
  body: {
    structuredQuery: {
      from: [{ collectionId: 'proposals' }],
      where: {
        compositeFilter: {
          op: 'OR',
          filters: [
            {
              fieldFilter: {
                field: { fieldPath: 'senderId' },
                op: 'EQUAL',
                value: { stringValue: 'alice' },
              },
            },
            {
              fieldFilter: {
                field: { fieldPath: 'receiverId' },
                op: 'EQUAL',
                value: { stringValue: 'alice' },
              },
            },
          ],
        },
      },
    },
  },
});
await expectStatus(participantProposals, 200, 'participant proposal query is allowed');
assert.equal(
  (Array.isArray(participantProposals.body) ? participantProposals.body : [])
    .filter((item) => item.document).length,
  1
);
await expectStatus(
  await write(
    'proposals/proposal-ab',
    { readBy: { alice: false, bob: true } },
    { uid: 'bob', updateMask: ['readBy'] }
  ),
  200,
  'participant marks their own chat as read'
);
await expectStatus(
  await write(
    'proposals/proposal-ab',
    { readBy: { alice: true, bob: true } },
    { uid: 'alice', updateMask: ['readBy'] }
  ),
  200,
  'other participant marks their own chat as read'
);
await expectStatus(
  await write(
    'proposals/proposal-ab',
    { readBy: { alice: false, bob: true } },
    { uid: 'bob', updateMask: ['readBy'] }
  ),
  403,
  'participant cannot mark the other user unread without a message'
);
await expectStatus(
  await write(
    'proposals/proposal-ab',
    { hiddenBy: { alice: true } },
    { uid: 'alice', updateMask: ['hiddenBy'] }
  ),
  200,
  'participant can hide a chat from their own inbox'
);
await expectStatus(
  await write(
    'proposals/proposal-ab',
    { hiddenBy: { alice: false, bob: true } },
    { uid: 'bob', updateMask: ['hiddenBy'] }
  ),
  403,
  'participant cannot hide the chat for the other user'
);
await expectStatus(
  await write(
    'proposals/proposal-ab',
    {
      messages: [
        {
          senderId: 'system',
          sender: 'Finito',
          text: 'Intercambio completado',
          time: 'now',
          isSystem: true,
        },
      ],
    },
    { uid: 'bob', updateMask: ['messages'] }
  ),
  403,
  'participant cannot append a system-authored message'
);
await expectStatus(
  await write(
    'proposals/proposal-ab',
    {
      messages: [
        {
          senderId: 'alice',
          sender: 'Alice',
          text: 'Forged',
          time: 'now',
          sentAt: Date.now(),
        },
      ],
    },
    { uid: 'bob', updateMask: ['messages'] }
  ),
  403,
  'participant cannot forge another sender'
);
const initialChatMessage = {
  senderId: 'bob',
  sender: 'Bob',
  text: 'Hello',
  time: 'now',
  sentAt: Date.now(),
};
const bobConfirmationMessage = {
  senderId: 'bob',
  sender: 'Bob',
  text: 'Confirmo el intercambio.',
  time: 'now',
  sentAt: Date.now(),
};
const aliceConfirmationMessage = {
  senderId: 'alice',
  sender: 'Alice',
  text: 'Confirmo el intercambio.',
  time: 'now',
  sentAt: Date.now(),
};
await expectStatus(
  await write(
    'proposals/proposal-ab',
    {
      messages: [initialChatMessage],
    },
    { uid: 'bob', updateMask: ['messages'] }
  ),
  403,
  'chat messages cannot be appended to the proposal document'
);
await expectStatus(
  await create(
    'proposals/proposal-ab/messages/message-bob',
    initialChatMessage,
    { uid: 'bob' }
  ),
  200,
  'participant creates a chat message in the subcollection'
);
await expectStatus(
  await request('/proposals/proposal-ab/messages/message-bob', { uid: 'charlie' }),
  403,
  'non-participant cannot read a chat message'
);
await expectStatus(
  await create(
    'proposals/proposal-ab/messages/message-forged',
    { ...initialChatMessage, senderId: 'alice', sender: 'Alice' },
    { uid: 'bob' }
  ),
  403,
  'participant cannot create a message for the other sender'
);
await expectStatus(
  await create(
    'proposals/proposal-ab/messages/message-too-long',
    { ...initialChatMessage, text: 'x'.repeat(4001) },
    { uid: 'bob' }
  ),
  403,
  'chat message length is restricted'
);
await expectStatus(
  await write(
    'proposals/proposal-ab',
    {
      lastMessage: initialChatMessage,
      readBy: { alice: false, bob: true },
      hiddenBy: { alice: false },
    },
    {
      uid: 'bob',
      updateMask: ['lastMessage', 'readBy', 'hiddenBy'],
    }
  ),
  200,
  'new message updates the preview and reopens the recipient inbox'
);
await expectStatus(
  await write(
    'proposals/proposal-ab',
    { lastMessage: { ...initialChatMessage, sender: 'Alice' } },
    { uid: 'bob', updateMask: ['lastMessage'] }
  ),
  403,
  'participant cannot forge the sender in the message preview'
);
await expectStatus(
  await write(
    'proposals/proposal-ab/messages/message-bob',
    { ...initialChatMessage, text: 'Edited old message' },
    { uid: 'bob', updateMask: ['text'] }
  ),
  403,
  'chat messages are immutable'
);
await expectStatus(
  await write(
    'proposals/proposal-ab',
    { status: 'completed', completedAt: Date.now() },
    { uid: 'bob', updateMask: ['status', 'completedAt'] }
  ),
  403,
  'participant cannot complete a proposal before both confirmations'
);
await expectStatus(
  await write(
    'proposals/proposal-ab',
    { hiddenBy: { alice: true } },
    { uid: 'alice', updateMask: ['hiddenBy'] }
  ),
  200,
  'participant can hide the chat again before a new confirmation'
);
await expectStatus(
  await write(
    'proposals/proposal-ab',
    {
      confirmations: { alice: true, bob: true },
      status: 'completed',
      completedAt: Date.now(),
    },
    {
      uid: 'bob',
      updateMask: ['confirmations', 'status', 'completedAt'],
    }
  ),
  403,
  'participant cannot confirm on behalf of the other participant'
);
await expectStatus(
  await write(
    'proposals/proposal-ab',
    {
      confirmations: { alice: false, bob: true },
      lastMessage: bobConfirmationMessage,
    },
    { uid: 'bob', updateMask: ['confirmations', 'lastMessage'] }
  ),
  200,
  'participant can confirm their own side'
);
await expectStatus(
  await create(
    'proposals/proposal-ab/messages/confirmation-bob',
    bobConfirmationMessage,
    { uid: 'bob' }
  ),
  200,
  'participant can append a confirmation as a separate message'
);
await expectStatus(
  await create(
    'proposals/proposal-ab/messages/confirmation-alice',
    aliceConfirmationMessage,
    { uid: 'alice' }
  ),
  200,
  'other participant can append their confirmation as a separate message'
);
await expectStatus(
  await write(
    'proposals/proposal-ab',
    {
      confirmations: { alice: true, bob: true },
      status: 'completed',
      completedAt: Date.now(),
      lastMessage: aliceConfirmationMessage,
    },
    {
      uid: 'alice',
      updateMask: [
        'confirmations',
        'status',
        'completedAt',
        'lastMessage',
      ],
    }
  ),
  200,
  'trade completes after both participants confirm'
);
await expectStatus(
  await write(
    'trades/trade-ab',
    { status: 'completed', completedAt: Date.now() },
    { uid: 'bob', updateMask: ['status', 'completedAt'] }
  ),
  200,
  'linked trade completes after both participants confirm'
);
await expectStatus(
  await write(
    'proposals/proposal-ab',
    { senderId: 'charlie' },
    { uid: 'bob', updateMask: ['senderId'] }
  ),
  403,
  'participant cannot change proposal participants'
);
console.log('PASS participant-scoped proposals and chat writes');

await expectStatus(
  await write(
    'reports/report-alice',
    {
      reporterId: 'alice',
      reporterName: 'Alice',
      targetUserId: 'bob',
      targetUserName: 'Bob',
      proposalId: null,
      tradeId: null,
      reason: 'other',
      reasonLabel: 'Other',
      note: '',
      createdAt: Date.now(),
      serverCreatedAt: SERVER_TIMESTAMP,
      status: 'new',
    },
    { uid: 'alice' }
  ),
  200,
  'user creates own report'
);
await expectStatus(
  await request('/reports/report-alice', { uid: 'bob' }),
  403,
  'other user cannot read report'
);
await expectStatus(
  await request('/reports/report-alice', {
    uid: 'admin-user',
    claims: { admin: true },
  }),
  200,
  'admin claim grants access to reports'
);
await expectStatus(
  await write(
    'reports/report-alice',
    { status: 'in_progress' },
    {
      uid: 'admin-user',
      claims: { admin: true },
      updateMask: ['status'],
    }
  ),
  200,
  'admin can update report status'
);
await expectStatus(
  await write(
    'reports/report-alice',
    { note: 'tampered' },
    {
      uid: 'admin-user',
      claims: { admin: true },
      updateMask: ['note'],
    }
  ),
  403,
  'admin cannot alter report content'
);
const adminReportsQuery = await request(':runQuery', {
  method: 'POST',
  uid: 'admin-user',
  claims: { admin: true },
  body: { structuredQuery: { from: [{ collectionId: 'reports' }] } },
});
await expectStatus(adminReportsQuery, 200, 'admin can query the report inbox');
console.log('PASS report privacy');

const feedback = {
  userId: 'alice',
  type: 'suggestion',
  message: 'Please add a puzzle search filter.',
  status: 'new',
  createdAt: { timestampValue: new Date().toISOString() },
};
await expectStatus(
  await write('feedback/feedback-alice', feedback, { uid: 'alice' }),
  200,
  'signed-in user submits feedback'
);
await expectStatus(
  await request('/feedback/feedback-alice', { uid: 'alice' }),
  200,
  'user can read their own feedback'
);
await expectStatus(
  await request('/feedback/feedback-alice', { uid: 'bob' }),
  403,
  'other user cannot read feedback'
);
await expectStatus(
  await request('/feedback/feedback-alice', {
    uid: 'admin-user',
    claims: { admin: true },
  }),
  200,
  'admin claim grants access to the feedback inbox'
);
const adminFeedbackQuery = await request(':runQuery', {
  method: 'POST',
  uid: 'admin-user',
  claims: { admin: true },
  body: { structuredQuery: { from: [{ collectionId: 'feedback' }] } },
});
await expectStatus(
  adminFeedbackQuery,
  200,
  'admin can query the full feedback inbox'
);
await expectStatus(
  await write(
    'feedback/feedback-alice',
    { status: 'in_progress' },
    {
      uid: 'admin-user',
      claims: { admin: true },
      updateMask: ['status'],
    }
  ),
  200,
  'admin can update feedback status'
);
await expectStatus(
  await write(
    'feedback/feedback-alice',
    { status: 'deleted' },
    {
      uid: 'admin-user',
      claims: { admin: true },
      updateMask: ['status'],
    }
  ),
  403,
  'admin feedback status is restricted'
);
const ownFeedbackQuery = await request(':runQuery', {
  method: 'POST',
  uid: 'alice',
  body: {
    structuredQuery: {
      from: [{ collectionId: 'feedback' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'userId' },
          op: 'EQUAL',
          value: { stringValue: 'alice' },
        },
      },
    },
  },
});
await expectStatus(
  ownFeedbackQuery,
  200,
  'user can query their feedback for account deletion'
);
assert.equal(
  (Array.isArray(ownFeedbackQuery.body) ? ownFeedbackQuery.body : [])
    .filter((item) => item.document).length,
  1
);
await expectStatus(
  await write(
    'feedback/feedback-forged',
    { ...feedback, userId: 'bob' },
    { uid: 'alice' }
  ),
  403,
  'user cannot submit feedback under another account'
);
await expectStatus(
  await write(
    'feedback/feedback-invalid',
    { ...feedback, type: 'other' },
    { uid: 'alice' }
  ),
  403,
  'feedback type is restricted to supported categories'
);
await expectStatus(
  await write(
    'feedback/feedback-alice',
    {},
    { uid: 'alice', updateMask: ['message'] }
  ),
  403,
  'users cannot modify submitted feedback'
);
await expectStatus(
  await request('/feedback/feedback-alice', {
    uid: 'alice',
    method: 'DELETE',
  }),
  200,
  'user can delete their own feedback'
);
console.log('PASS feedback privacy and validation');

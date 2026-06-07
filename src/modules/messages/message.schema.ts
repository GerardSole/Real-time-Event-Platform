const authorSchema = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    username: { type: 'string' },
  },
};

export const messageResponseSchema = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    channelId: { type: 'string', format: 'uuid' },
    content: { type: 'string' },
    editedAt: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    createdAt: { type: 'string' },
    author: authorSchema,
  },
};

export const pagedMessagesResponseSchema = {
  type: 'object',
  properties: {
    messages: { type: 'array', items: messageResponseSchema },
    total: { type: 'integer' },
    limit: { type: 'integer' },
    offset: { type: 'integer' },
  },
};

export const sendMessageBodySchema = {
  type: 'object',
  required: ['content'],
  additionalProperties: false,
  properties: {
    content: { type: 'string', minLength: 1, maxLength: 4000 },
  },
} as const;

export const editMessageBodySchema = {
  type: 'object',
  required: ['content'],
  additionalProperties: false,
  properties: {
    content: { type: 'string', minLength: 1, maxLength: 4000 },
  },
} as const;

export const channelParamsSchema = {
  type: 'object',
  required: ['channelId'],
  properties: { channelId: { type: 'string', format: 'uuid' } },
} as const;

export const messageParamsSchema = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'string', format: 'uuid' } },
} as const;

export const listMessagesQuerySchema = {
  type: 'object',
  properties: {
    limit: { type: 'integer', minimum: 1, maximum: 100, default: 50 },
    offset: { type: 'integer', minimum: 0, default: 0 },
  },
} as const;

export const errorResponseSchema = {
  type: 'object',
  properties: {
    error: { type: 'string' },
    message: { type: 'string' },
  },
};

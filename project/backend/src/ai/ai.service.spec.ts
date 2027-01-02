import { ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import type { DocumentsService } from '../documents/documents.service.js';
import type { PublicUser } from '../users/user.types.js';
import type { AiRepository } from './ai.repository.js';
import { AiService } from './ai.service.js';

const user: PublicUser = {
  id: 7,
  email: 'user@example.com',
  nickname: 'user',
  role: 'USER',
  avatarUrl: null,
};

describe('AiService', () => {
  it('returns ai_not_configured when no provider key is configured', async () => {
    const findChat = vi.fn().mockResolvedValue({
      id: 3,
      projectId: 11,
      userId: user.id,
      title: '',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    const repository = { findChat } as unknown as AiRepository;
    const documents = {
      getEditableProjectContext: vi.fn().mockResolvedValue({
        id: 11,
        title: 'Project',
        description: '',
      }),
    } as unknown as DocumentsService;
    const config = {
      get: vi.fn(),
    } as unknown as ConfigService;
    const service = new AiService(repository, documents, config, null);

    const error = await service
      .prepareMessage('project', 3, { content: 'Hello' }, user)
      .catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(ServiceUnavailableException);
    const exception = error as ServiceUnavailableException;
    expect(exception.getStatus()).toBe(503);
    expect(exception.getResponse()).toEqual({
      message: 'AI provider is not configured',
      errorCode: 'ai_not_configured',
    });
    expect(findChat).toHaveBeenCalledWith(11, user.id, 3);
  });
});

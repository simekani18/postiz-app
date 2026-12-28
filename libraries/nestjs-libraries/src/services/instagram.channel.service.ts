import { Injectable } from '@nestjs/common';
import { IntegrationService } from '@gitroom/nestjs-libraries/database/prisma/integrations/integration.service';

export interface InstagramChannel {
  id: string;
  name: string;
  handle: string | null;
}

export interface InstagramCredentials {
  pageToken: string;
  igUserId: string;
}

// Single responsibility: the org's connected Instagram channels and their
// already-stored tokens. Tokens are for other services only, never a response.
@Injectable()
export class InstagramChannelService {
  constructor(private _integrationService: IntegrationService) {}

  async list(organizationId: string): Promise<InstagramChannel[]> {
    const all = await this._integrationService.getIntegrationsList(
      organizationId
    );
    return (all || [])
      .filter((i) => i.providerIdentifier === 'instagram' && !i.deletedAt)
      .map((i) => ({ id: i.id, name: i.name, handle: i.profile ?? null }));
  }

  async credentials(
    organizationId: string,
    channelId: string
  ): Promise<InstagramCredentials | null> {
    const full = await this._integrationService.getIntegrationById(
      organizationId,
      channelId
    );
    if (!full?.token) {
      return null;
    }
    // Instagram tokens are stored as "<pageToken>___<userToken>".
    const [pageToken] = full.token.split('___');
    return { pageToken, igUserId: full.internalId };
  }
}

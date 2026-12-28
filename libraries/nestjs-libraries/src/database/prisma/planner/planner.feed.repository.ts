import { Injectable } from '@nestjs/common';
import { PrismaRepository } from '@gitroom/nestjs-libraries/database/prisma/prisma.service';

// Read only: calendar posts of one channel that are not on Instagram yet.
@Injectable()
export class PlannerFeedRepository {
  constructor(private _post: PrismaRepository<'post'>) {}

  getUpcoming(organizationId: string, integrationIds: string[]) {
    return this._post.model.post.findMany({
      where: {
        organizationId,
        integrationId: { in: integrationIds },
        parentPostId: null,
        deletedAt: null,
        state: { in: ['DRAFT', 'QUEUE'] },
      },
      select: {
        id: true,
        integrationId: true,
        state: true,
        publishDate: true,
        content: true,
        image: true,
        settings: true,
      },
      orderBy: { publishDate: 'desc' },
    });
  }
}

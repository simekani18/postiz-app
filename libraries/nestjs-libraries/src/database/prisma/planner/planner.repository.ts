import { Injectable } from '@nestjs/common';
import { PrismaRepository } from '@gitroom/nestjs-libraries/database/prisma/prisma.service';
import { UpsertStoryPlanDto } from '@gitroom/nestjs-libraries/dtos/planner/planner.dto';
import { v4 as uuidv4 } from 'uuid';

// Persistence for Story/Post plans. One responsibility: StoryPlan rows scoped
// to an organization. No Immich or audio concerns live here.
@Injectable()
export class PlannerRepository {
  constructor(private _storyPlan: PrismaRepository<'storyPlan'>) {}

  getPlans(organizationId: string) {
    return this._storyPlan.model.storyPlan.findMany({
      where: { organizationId, deletedAt: null },
      orderBy: { updatedAt: 'desc' },
    });
  }

  getPlan(organizationId: string, id: string) {
    return this._storyPlan.model.storyPlan.findFirst({
      where: { id, organizationId, deletedAt: null },
    });
  }

  // Create when there is no id, otherwise update only a row this org already
  // owns. updateMany is scoped by organizationId so an id belonging to another
  // org can never be overwritten; a miss updates nothing and we report it.
  async upsertPlan(organizationId: string, body: UpsertStoryPlanDto) {
    const payload = {
      name: body.name,
      format: body.format,
      kind: body.kind,
      data: body.data as any,
    };

    if (!body.id) {
      return this._storyPlan.model.storyPlan.create({
        data: { id: uuidv4(), organizationId, ...payload },
      });
    }

    const { count } = await this._storyPlan.model.storyPlan.updateMany({
      where: { id: body.id, organizationId, deletedAt: null },
      data: payload,
    });

    if (!count) {
      throw new Error('Plan not found');
    }

    return this.getPlan(organizationId, body.id);
  }

  async deletePlan(organizationId: string, id: string) {
    await this._storyPlan.model.storyPlan.updateMany({
      where: { id, organizationId },
      data: { deletedAt: new Date() },
    });
    return { id };
  }
}

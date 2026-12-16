import { Injectable, NotFoundException } from '@nestjs/common';
import { PlannerRepository } from '@gitroom/nestjs-libraries/database/prisma/planner/planner.repository';
import { UpsertStoryPlanDto } from '@gitroom/nestjs-libraries/dtos/planner/planner.dto';

// Thin application service over the repository. Keeps the controller free of
// persistence details and turns a missing row into a 404.
@Injectable()
export class PlannerService {
  constructor(private _plannerRepository: PlannerRepository) {}

  getPlans(organizationId: string) {
    return this._plannerRepository.getPlans(organizationId);
  }

  async getPlan(organizationId: string, id: string) {
    const plan = await this._plannerRepository.getPlan(organizationId, id);
    if (!plan) {
      throw new NotFoundException('Plan not found');
    }
    return plan;
  }

  async upsertPlan(organizationId: string, body: UpsertStoryPlanDto) {
    try {
      return await this._plannerRepository.upsertPlan(organizationId, body);
    } catch (err) {
      throw new NotFoundException('Plan not found');
    }
  }

  deletePlan(organizationId: string, id: string) {
    return this._plannerRepository.deletePlan(organizationId, id);
  }
}

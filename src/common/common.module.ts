import { Global, Module } from '@nestjs/common';
import { CacheModule } from '../cache/cache.module';
import { EnrollmentsModule } from '../enrollments/enrollments.module';
import { EnrollmentGuard } from './guards/enrollment.guard';
import { OwnershipGuard } from './guards/ownership.guard';
import { PlanGuard } from './guards/plan.guard';
import { RolesGuard } from './guards/roles.guard';

@Global()
@Module({
  imports: [CacheModule, EnrollmentsModule],
  providers: [RolesGuard, OwnershipGuard, EnrollmentGuard, PlanGuard],
  exports: [RolesGuard, OwnershipGuard, EnrollmentGuard, PlanGuard],
})
export class CommonModule {}

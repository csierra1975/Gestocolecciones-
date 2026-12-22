import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { AccessMember } from '../api/generated/models/access-member';
import type { AccessOverview } from '../api/generated/models/access-overview';
import type { GrantRoleRequest } from '../api/generated/models/grant-role-request';
import { AccessService } from '../api/generated/services/access.service';

export type { AccessMember, AccessOverview, GrantRoleRequest };

/** Permisos de la aplicación (súper administrador) sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class AccessApi {
  private readonly access = inject(AccessService);

  overview(): Observable<AccessOverview> {
    return this.access.getAccessOverview();
  }

  grant(body: GrantRoleRequest): Observable<AccessMember> {
    return this.access.grantRole({ body });
  }
}

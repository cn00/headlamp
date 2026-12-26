/*
 * Copyright 2026 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import _ from 'lodash';
import React from 'react';

export interface ResourceEditFormState {
  kind: string;
  baseline: Record<string, any>;
}

export const ResourceEditFormContext = React.createContext<ResourceEditFormState | null>(null);

/** Fields that cannot generally be changed on an existing Kubernetes resource. */
export function isImmutableEditField(kind: string, path: string): boolean {
  if (path === 'metadata.name' || path === 'metadata.namespace') return true;
  if (
    ['Deployment', 'DaemonSet', 'ReplicaSet', 'StatefulSet'].includes(kind) &&
    path.startsWith('spec.selector.')
  ) {
    return true;
  }
  if (kind === 'Pod' && path === 'spec.nodeName') return true;
  if (kind === 'StatefulSet' && path === 'spec.serviceName') return true;
  if (kind === 'Job' && (path === 'spec.completions' || path.startsWith('spec.template.'))) {
    return true;
  }
  if (
    kind === 'PersistentVolumeClaim' &&
    ['spec.accessModes', 'spec.storageClassName', 'spec.volumeName'].includes(path)
  ) {
    return true;
  }
  if (kind === 'Service' && path === 'spec.clusterIP') return true;
  return kind === 'EndpointSlice' && path === 'addressType';
}

/** Apply creation-form cleanup only when its controlling field was edited in the form. */
export function prepareEditedResource(
  kind: string,
  previous: Record<string, any>,
  next: Record<string, any>
): Record<string, any> {
  if (
    (kind === 'DaemonSet' || kind === 'StatefulSet') &&
    _.get(previous, 'spec.updateStrategy.type') !== 'OnDelete' &&
    _.get(next, 'spec.updateStrategy.type') === 'OnDelete' &&
    _.has(next, 'spec.updateStrategy.rollingUpdate')
  ) {
    const updated = _.cloneDeep(next);
    _.unset(updated, 'spec.updateStrategy.rollingUpdate');
    return updated;
  }

  const previousType = _.get(previous, 'spec.type');
  const nextType = _.get(next, 'spec.type');
  const ports: unknown = _.get(next, 'spec.ports');
  if (
    kind === 'Service' &&
    ['NodePort', 'LoadBalancer'].includes(previousType) &&
    !['NodePort', 'LoadBalancer'].includes(nextType) &&
    Array.isArray(ports) &&
    ports.some(port => port && typeof port === 'object' && 'nodePort' in port)
  ) {
    const updated = _.cloneDeep(next);
    updated.spec.ports.forEach((port: unknown) => {
      if (port && typeof port === 'object' && !Array.isArray(port)) {
        delete (port as Record<string, unknown>).nodePort;
      }
    });
    return updated;
  }

  return next;
}

import { useRef, useState } from 'react';
import { BpmnDesigner, BpmnPropertiesPanel } from '@aidevlib/bpmn-nova-react';
import '@aidevlib/bpmn-nova-react/styles.css';

function ApprovalButtons({ value = [], onChange }) {
  return (
    <div>
      {['approve', 'reject', 'return'].map((action) => (
        <label key={action} style={{ marginRight: 8 }}>
          <input
            type="checkbox"
            checked={value.includes(action)}
            onChange={(event) => onChange(event.target.checked ? [...value, action] : value.filter((item) => item !== action))}
          />
          {action}
        </label>
      ))}
    </div>
  );
}

export default function ReactPropertiesExample({ xml }) {
  const designerRef = useRef(null);
  const [designer, setDesigner] = useState(null);

  const companyProvider = {
    id: 'company-provider',
    priority: 450,
    appliesTo: { kind: 'node', nodeType: 'userTask' },
    getGroups() {
      return [{
        id: 'company',
        label: '公司扩展',
        position: { after: 'task-config' },
        entries: [{
          id: 'buttons',
          type: 'company:buttons',
          label: '审批按钮',
          getValue: (ctx) => String(ctx.extensions.get('company:buttons', 'approve,reject')).split(',').filter(Boolean),
          setValue: (ctx, value) => ctx.extensions.set('company:buttons', value.join(',')),
        }],
      }];
    },
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 360px', height: 760 }}>
      <BpmnDesigner
        ref={designerRef}
        xml={xml}
        engine="flowable"
        onChange={() => setDesigner(designerRef.current?.instance || null)}
      />
      {designer && (
        <BpmnPropertiesPanel
          designer={designer}
          providers={[companyProvider]}
          components={{ 'company:buttons': ApprovalButtons }}
        />
      )}
    </div>
  );
}

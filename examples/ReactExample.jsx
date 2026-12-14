import { useState } from 'react';
import { BpmnDesigner, BpmnViewer } from '@aidevlib/bpmn-nova-react';
import '@aidevlib/bpmn-nova-react/styles.css';

export default function Example({ initialXml, runtime }) {
  const [model, setModel] = useState(null);
  return (
    <div style={{ height: 720 }}>
      <BpmnDesigner xml={initialXml} engine="flowable" onChange={setModel} />
      {/* 审批详情页可单独使用： */}
      {/* <BpmnViewer model={model} runtime={runtime} projection="approval" /> */}
    </div>
  );
}

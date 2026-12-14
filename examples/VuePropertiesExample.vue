<script setup>
import { h, ref } from 'vue'
import { BpmnDesigner, BpmnPropertiesPanel } from '@aidevlib/bpmn-nova-vue'
import '@aidevlib/bpmn-nova-vue/styles.css'

const props = defineProps({ xml: String })
const designerRef = ref(null)
const designer = ref(null)

const ButtonPermissions = {
  props: ['value', 'onChange'],
  setup(componentProps) {
    return () => h('div', ['approve', 'reject', 'return'].map((action) => h('label', { style: 'margin-right:8px' }, [
      h('input', {
        type: 'checkbox',
        checked: (componentProps.value || []).includes(action),
        onChange: (event) => componentProps.onChange(event.target.checked
          ? [...(componentProps.value || []), action]
          : (componentProps.value || []).filter((item) => item !== action)),
      }),
      action,
    ])))
  },
}

const provider = {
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
    }]
  },
}

function ready() {
  designer.value = designerRef.value?.getInstance?.() || null
}
</script>

<template>
  <div style="display:grid;grid-template-columns:1fr 360px;height:760px">
    <BpmnDesigner ref="designerRef" :xml="props.xml" engine="flowable" @change="ready" />
    <BpmnPropertiesPanel
      v-if="designer"
      :designer="designer"
      :providers="[provider]"
      :components="{ 'company:buttons': ButtonPermissions }"
    />
  </div>
</template>

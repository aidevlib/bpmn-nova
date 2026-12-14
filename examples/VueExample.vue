<script setup>
import { ref } from 'vue'
import { BpmnDesigner, BpmnViewer } from '@aidevlib/bpmn-nova-vue'
import '@aidevlib/bpmn-nova-vue/styles.css'

const props = defineProps({ initialXml: String, runtime: Object })
const model = ref(null)
</script>

<template>
  <div style="height: 720px">
    <BpmnDesigner :xml="props.initialXml" engine="flowable" @change="value => model = value" />
    <!-- 审批详情页：<BpmnViewer :model="model" :runtime="props.runtime" projection="approval" /> -->
  </div>
</template>

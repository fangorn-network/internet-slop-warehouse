import type { CanonicalRoadCommandScript } from './command-script-types.ts'

export const singleRoundaboutCommandScript: CanonicalRoadCommandScript = {
  id: 'command-single-roundabout',
  name: 'Preset-authored single-lane roundabout',
  presetIds: ['de-urban-two-way', 'de-roundabout-single-ring'],
  commands: [{
    type: 'create-single-lane-roundabout',
    spec: {
      id: 'roundabout',
      center: { x: 0, y: 0 },
      referenceRadius: 18,
      ringTemplateId: 'de-roundabout-single-ring|base',
      ringLaneRole: 'circulation',
      arms: [
        { key: 'east', roadId: 'east', angle: 0, templateId: 'de-urban-two-way|base', inboundLaneRole: 'inbound', outboundLaneRole: 'outbound' },
        { key: 'north', roadId: 'north', angle: Math.PI / 2, templateId: 'de-urban-two-way|base', inboundLaneRole: 'inbound', outboundLaneRole: 'outbound' },
        { key: 'west', roadId: 'west', angle: Math.PI, templateId: 'de-urban-two-way|base', inboundLaneRole: 'inbound', outboundLaneRole: 'outbound' },
        { key: 'south', roadId: 'south', angle: Math.PI * 1.5, templateId: 'de-urban-two-way|base', inboundLaneRole: 'inbound', outboundLaneRole: 'outbound' },
      ],
    },
  }],
}

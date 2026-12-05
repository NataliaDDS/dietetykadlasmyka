import type {ArrayOfObjectsInputProps, BlockDecoratorProps} from 'sanity'

export function HeadingAccent(props: BlockDecoratorProps) {
  return <span style={{color: '#c75b62', fontStyle: 'italic'}}>{props.children}</span>
}
export function HeroHeadingInput(props: ArrayOfObjectsInputProps) {
  const blocks = (props.value || []) as Array<{
    _key: string
    children?: Array<{_key: string; text?: string; marks?: string[]}>
  }>
  return (
    <div>
      {props.renderDefault(props)}
      <div
        style={{
          marginTop: 16,
          padding: 20,
          background: '#fff7f5',
          borderRadius: 10,
          color: '#48302f',
        }}
      >
        <div style={{font: '12px sans-serif', marginBottom: 12}}>Podgląd nagłówka</div>
        <div
          style={{
            fontFamily: 'Georgia, serif',
            fontSize: 36,
            lineHeight: 1.12,
            overflowWrap: 'anywhere',
          }}
        >
          {blocks.map((block) => (
            <div key={block._key} style={{whiteSpace: 'pre-wrap'}}>
              {block.children?.map((child) => (
                <span
                  key={child._key}
                  style={
                    child.marks?.includes('accent')
                      ? {color: '#c75b62', fontStyle: 'italic'}
                      : undefined
                  }
                >
                  {child.text}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

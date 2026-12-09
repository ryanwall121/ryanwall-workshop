// Block editor side of the Accessible Accordion block.
// Plain JavaScript with no build step: wp.element.createElement is what JSX compiles to,
// so `el('p', props, child)` here is `<p {...props}>{child}</p>` in a JSX block.
( function ( blocks, element, blockEditor, components, i18n ) {
	const el = element.createElement;
	const { useBlockProps, RichText, InspectorControls } = blockEditor;
	const { PanelBody, SelectControl, ToggleControl, Button } = components;
	const __ = i18n.__;

	function Edit( { attributes, setAttributes } ) {
		const { items, headingLevel, single } = attributes;
		const heading = 'h' + headingLevel;

		// Attributes must be replaced, not changed in place, or the editor won't notice.
		const update = ( index, key, value ) =>
			setAttributes( { items: items.map( ( item, i ) => ( i === index ? { ...item, [ key ]: value } : item ) ) } );
		const add = () => setAttributes( { items: [ ...items, { title: '', body: '' } ] } );
		const remove = ( index ) => setAttributes( { items: items.filter( ( _, i ) => i !== index ) } );

		return el(
			element.Fragment,
			null,
			el(
				InspectorControls,
				null,
				el(
					PanelBody,
					{ title: __( 'Settings', 'rww-accordion' ) },
					el( SelectControl, {
						label: __( 'Heading level', 'rww-accordion' ),
						help: __( 'Pick the level that fits the page outline. It doesn\'t change the look.', 'rww-accordion' ),
						value: String( headingLevel ),
						options: [ 2, 3, 4, 5, 6 ].map( ( n ) => ( { label: 'H' + n, value: String( n ) } ) ),
						onChange: ( value ) => setAttributes( { headingLevel: Number( value ) } ),
						__nextHasNoMarginBottom: true,
					} ),
					el( ToggleControl, {
						label: __( 'Open one section at a time', 'rww-accordion' ),
						checked: single,
						onChange: ( value ) => setAttributes( { single: value } ),
						__nextHasNoMarginBottom: true,
					} )
				)
			),
			el(
				'div',
				useBlockProps( { className: 'rww-accordion-editor' } ),
				items.map( ( item, i ) =>
					el(
						'div',
						{ key: i, className: 'rww-accordion-editor__item' },
						el( RichText, {
							tagName: heading,
							value: item.title,
							onChange: ( value ) => update( i, 'title', value ),
							placeholder: __( 'Question', 'rww-accordion' ),
							allowedFormats: [ 'core/bold', 'core/italic' ],
						} ),
						el( RichText, {
							tagName: 'p',
							value: item.body,
							onChange: ( value ) => update( i, 'body', value ),
							placeholder: __( 'Answer', 'rww-accordion' ),
						} ),
						items.length > 1 &&
							el( Button, { variant: 'link', isDestructive: true, onClick: () => remove( i ) }, __( 'Remove section', 'rww-accordion' ) )
					)
				),
				el( Button, { variant: 'secondary', className: 'rww-accordion-editor__add', onClick: add }, __( 'Add section', 'rww-accordion' ) )
			)
		);
	}

	// What gets saved into the post. It's the same markup as the Component Library's accordion,
	// and the same accordion.js (loaded by block.json's viewScriptModule) wires it up on the front end.
	function save( { attributes } ) {
		const { items, headingLevel, single } = attributes;
		const heading = 'h' + headingLevel;
		const props = useBlockProps.save( single ? { single: '' } : {} );
		return el(
			'rw-accordion',
			props,
			items.flatMap( ( item, i ) => [
				el(
					heading,
					{ key: 'h' + i },
					el( RichText.Content, { tagName: 'button', type: 'button', 'aria-expanded': 'false', value: item.title } )
				),
				el( 'div', { key: 'p' + i, hidden: true }, el( RichText.Content, { tagName: 'p', value: item.body } ) ),
			] )
		);
	}

	// Name, attributes and files come from block.json, which WordPress already registered in PHP.
	blocks.registerBlockType( 'rww/accordion', { edit: Edit, save } );
} )( window.wp.blocks, window.wp.element, window.wp.blockEditor, window.wp.components, window.wp.i18n );

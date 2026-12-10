<?php
// Tells WordPress which of its own scripts editor.js uses, so they load first.
// A build tool usually writes this file; editor.js has no build step, so it's written by hand.
return array(
	'dependencies' => array( 'wp-blocks', 'wp-element', 'wp-block-editor', 'wp-components', 'wp-i18n' ),
	'version'      => '1.0.0',
);

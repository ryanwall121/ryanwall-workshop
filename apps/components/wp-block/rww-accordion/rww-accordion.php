<?php
/**
 * Plugin Name:       Accessible Accordion Block
 * Description:       An accordion block that works with a keyboard and a screen reader. Same code as the Ryan Wall Workshop Component Library.
 * Version:           1.0.0
 * Requires at least: 6.5
 * Requires PHP:      7.4
 * Author:            Ryan Wall
 * Author URI:        https://ryanwallworkshop.com/
 * License:           GPL-2.0-or-later
 * Text Domain:       rww-accordion
 */

// Stop if this file is opened directly instead of loaded by WordPress.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

// Everything about the block (scripts, styles, attributes) is in block.json.
// WordPress 6.5+ reads it, and loads the front-end script only on pages that use the block.
add_action( 'init', function () {
	register_block_type( __DIR__ );
} );

<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Component\GjsBuilder\Administrator\Model;

use Joomla\CMS\Factory;
use Joomla\CMS\Form\Form;
use Joomla\CMS\MVC\Model\AdminModel;
use Joomla\CMS\Table\Table;
use AntzCode\Component\GjsBuilder\Administrator\Service\CssSanitiser;
use AntzCode\Component\GjsBuilder\Administrator\Service\DocumentStore;
use AntzCode\Component\GjsBuilder\Administrator\Service\FormLayout;

\defined('_JEXEC') or die;

/**
 * One form. Its layout is edited in the builder (form mode). The schema is extracted from the layout on
 * every save; the builder's project data and CSS arrive in the same side channel as for articles.
 */
class FormModel extends AdminModel
{
    public $typeAlias = 'com_gjsbuilder.form';

    private const MAX_PROJECT = 5 * 1024 * 1024;
    private const MAX_CSS     = 1024 * 1024;

    public function getTable($name = 'Form', $prefix = 'Administrator', $options = [])
    {
        return parent::getTable($name, $prefix, $options);
    }

    public function getForm($data = [], $loadData = true)
    {
        $form = $this->loadForm('com_gjsbuilder.form', 'form', ['control' => 'jform', 'load_data' => $loadData]);

        return $form ?: false;
    }

    protected function loadFormData()
    {
        $data = Factory::getApplication()->getUserState('com_gjsbuilder.edit.form.data', []);

        return $data ?: $this->getItem();
    }

    public function getItem($pk = null)
    {
        $item = parent::getItem($pk);

        if ($item) {
            $item->settings = json_decode((string) ($item->settings_json ?? ''), true) ?: [];
        }

        return $item;
    }

    public function save($data)
    {
        $layout = (string) ($data['layout_html'] ?? '');
        $schema = FormLayout::extractSchema($layout);
        $table  = $this->getTable();
        $id     = (int) ($data['id'] ?? 0);

        if ($id > 0) {
            $table->load($id);
        }

        $schema['version']      = $this->schemaVersion($table, $schema);
        $data['schema_json']    = json_encode($schema, JSON_UNESCAPED_UNICODE);
        $data['schema_version'] = $schema['version'];
        $data['settings_json']  = json_encode((array) ($data['settings'] ?? []), JSON_UNESCAPED_UNICODE);
        unset($data['settings']);

        // The builder's document UUID is the form's: it scopes the form's CSS.
        $uuid         = DocumentStore::findUuids($layout)[0] ?? ($table->uuid ?: DocumentStore::newUuid());
        $data['uuid'] = $uuid;

        $side = Factory::getApplication()->getInput()->post->get('gjsbuilder', [], 'raw');
        $side = \is_array($side) ? ($side['layout_html'] ?? null) : null;

        if (\is_array($side)) {
            $project = (string) ($side['project'] ?? '');
            $css     = (string) ($side['css'] ?? '');

            if ($project !== '' && \strlen($project) <= self::MAX_PROJECT && \is_array(json_decode($project, true))) {
                $data['project_json'] = $project;
            }

            $data['css'] = \strlen($css) <= self::MAX_CSS ? CssSanitiser::sanitise($css, $uuid) : '';
        }

        return parent::save($data);
    }

    /** Bumped whenever the fields change, so each submission records the schema it was made against. */
    private function schemaVersion(Table $table, array $schema): int
    {
        $old = json_decode((string) ($table->schema_json ?? ''), true);

        if (!\is_array($old)) {
            return 1;
        }

        $version = (int) ($table->schema_version ?: 1);

        return ($old['fields'] ?? []) === $schema['fields'] ? $version : $version + 1;
    }

    protected function prepareTable($table)
    {
        $table->title = htmlspecialchars_decode((string) $table->title, ENT_QUOTES);
    }

    protected function preprocessForm(Form $form, $data, $group = 'content')
    {
        parent::preprocessForm($form, $data, $group);
    }
}

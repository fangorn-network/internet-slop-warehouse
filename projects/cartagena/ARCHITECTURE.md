# Cartagena facade kit

Ciudad Amurallada uses original modular geometry based on documented features of domestic architecture in Cartagena de Indias. The district's historical typology describes masonry portadas, street-level portones and accessory shops, upper balconies, and the route from the zaguán to the patio. The casa-patio study documents projecting timber grilles, masonry sills and tejaroz canopies. The Banco de la República collection shows the relationship between woodwork, lime-finished walls and clay tile. [District typology](https://vuc.cartagena.gov.co/documentos/normatividad/DECRETO_0977_de_2001.pdf#page=151) · [Casa-patio study](https://scielo.senescyt.gob.ec/scielo.php?script=sci_arttext&pid=S1390-92742018000400007) · [Banco de la República photograph](https://babel.banrepcultural.org/digital/collection/hernan-diaz/id/916)

The Blender kit builds open timber leaves from individual boards, hinge pins, cross battens, and ring pulls. The wooden reja has a layered masonry sill and a sloped clay-tile canopy. Balcony and grille balusters share a continuous turned profile built with the Warehouse's pinned OpenHouse mesh builder. The existing 3.6 m bay, opening sizes, material roles, tile IDs and sockets carry these details through WFC into the street. [OpenHouse mirror](../../ingestion/github/openhouse-3d.json)

From the Warehouse root, build the near and far meshes together.

```sh
blender -b --factory-startup -t 2 --python-exit-code 1 --python projects/cartagena/blender/kit.py
```

The generator writes the meshes and tile table to `projects/cartagena/out`. The matching release assets are in `parts/cartagena`.

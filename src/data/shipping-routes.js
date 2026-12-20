// Port pairs are real; approximate game waypoints are not charted sailing directions.
// [latitude, longitude]. Near-port waypoints were checked against OSM water polygons.
const queensGate=[33.7225,-118.1838];
const honoluluMouth=[[21.267,-157.885],[21.290,-157.876],[21.2999,-157.8686],[21.304,-157.8679],[21.3075,-157.8696],[21.310,-157.8739],[21.312,-157.8768],[21.3144,-157.8795]];
export const SHIPPING_ROUTES=[
 {id:'PC101',name:'Pacific Meridian',kind:'container',length:164,beam:25,cruise:10.3,harbor:4.8,
  ports:['Long Beach','Honolulu'], source:'https://www.matson.com/matnav/services/hawaii.html',
  points:[[33.7552,-118.2165],[33.7500,-118.2177],[33.7447,-118.2163],[33.7412,-118.2170],
   [33.7360,-118.2100],[33.7300,-118.1920],[33.725,-118.1848],queensGate,[33.697,-118.182],[33.590,-118.235],
   [33.343,-118.11],[32.59,-118.14],[32.53,-119.08],[31.00,-126.00],[27.70,-138.00],[23.75,-150.00],[21.9,-154.5],[20.48,-155.95],[20.36,-156.40],[20.48,-157.10],[20.75,-157.60],[21.09,-157.86],
   ...honoluluMouth,[21.31515,-157.8847]]},
 {id:'HA204',name:'Island Relay',kind:'barge',length:107,beam:19,cruise:5.7,harbor:3.7,
  ports:['Honolulu','Kahului'], source:'https://htbyb.com/sailing-schedules/',
  points:[[21.3170,-157.8823],[21.3157,-157.8816],[21.3149,-157.8795],...honoluluMouth.toReversed(),
   [21.157,-157.713],[21.225,-157.48],[21.310,-157.00],[21.300,-156.73],[21.230,-156.55],[21.030,-156.463],
   [20.952,-156.451],[20.916,-156.463],[20.9030,-156.4710],[20.8981,-156.4721],[20.8945,-156.4721]]}
];
